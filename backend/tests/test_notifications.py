from unittest.mock import Mock
import pytest
from ingestion import notifications, handler

PRODUCT = {'productId': 'p', 'productName': 'Headphones', 'searchQuery': 'headphones',
           'listings': [{'listingId': 'p:shop:new', 'retailer': 'Shop', 'condition': 'new'}]}
LISTING = PRODUCT['listings'][0]
NOW = '2026-12-01T12:00:00+00:00'
OLD = {'timestamp': '2026-11-30T12:00:00+00:00', 'price': 100}

@pytest.mark.parametrize('price,expected', [(95, True), (95.01, False), (100, False), (105, False), (0, False)])
def test_threshold(price, expected):
    assert bool(notifications.build_alert(PRODUCT, LISTING, {'extracted_price': price}, OLD, NOW)) == expected


def test_first_observation_and_replay():
    for previous in (None, dict(OLD, timestamp=NOW)):
        assert notifications.build_alert(PRODUCT, LISTING, {'extracted_price': 80}, previous, NOW) is None


def test_digest(monkeypatch):
    client = Mock()
    monkeypatch.setattr(notifications.boto3, 'client', lambda service: client)
    alert = notifications.build_alert(PRODUCT, LISTING, {'extracted_price': 90}, OLD, NOW)
    notifications.publish_digest('topic', [alert, alert], NOW)
    client.publish.assert_called_once()
    assert client.publish.call_args.kwargs['Message'].count('Headphones | Shop | new') == 1


@pytest.mark.parametrize('enabled,fail', [(False, False), (True, False), (True, True)])
def test_ingestion(monkeypatch, enabled, fail):
    monkeypatch.setenv('PRICE_ALERT_TOPIC_ARN', 'topic' if enabled else '')
    monkeypatch.setattr(handler, '_get_api_key', lambda: 'test')
    monkeypatch.setattr(handler, 'fetch_shopping_results', lambda *args: [])
    monkeypatch.setattr(handler, 'best_match', lambda *args: {'extracted_price': 90})
    db = Mock()
    db.get_products.return_value = [PRODUCT]
    db.get_latest_observation.return_value = OLD
    monkeypatch.setattr(handler, 'database', db)
    publish = Mock(side_effect=RuntimeError('failure') if fail else None)
    monkeypatch.setattr(notifications, 'publish_digest', publish)
    result = handler.lambda_handler({}, None)
    db.put_observation.assert_called_once()
    assert result['recorded'] == 1
    assert result['alertsSent'] == int(enabled and not fail)
    assert bool(result['notificationErrors']) == fail
    assert publish.call_count == int(enabled)
    assert db.get_latest_observation.call_count == int(enabled)


def test_digest_link_has_no_raw_spaces(monkeypatch):
    client = Mock()
    monkeypatch.setattr(notifications.boto3, 'client', lambda service: client)
    url = 'https://www.google.com/search?q=Nintendo Switch OLED&prds=a:1|b:2'
    alert = notifications.build_alert(PRODUCT, LISTING, {'extracted_price': 90, 'product_link': url}, OLD, NOW)
    notifications.publish_digest('topic', [alert], NOW)
    message = client.publish.call_args.kwargs['Message']
    assert 'q=Nintendo%20Switch%20OLED&prds=a:1%7Cb:2' in message
