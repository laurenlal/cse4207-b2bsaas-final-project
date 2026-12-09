"""Optional shared SNS digest. No network access until publish_digest is called."""
import boto3
from requests.utils import requote_uri
from decimal import Decimal, InvalidOperation
from shared.analytics import DROP_THRESHOLD


def build_alert(product, listing, match, previous, now):
    if not previous or previous['timestamp'] >= now:
        return None
    try:
        old = Decimal(str(previous['price']))
        new = Decimal(str(match['extracted_price']))
        if not old.is_finite() or not new.is_finite() or old <= 0 or new <= 0:
            return None
        drop = (old - new) / old
        if drop < Decimal(str(DROP_THRESHOLD)):
            return None
    except (InvalidOperation, KeyError, ValueError):
        return None
    return {
        'listingId': listing['listingId'], 'product': product['productName'],
        'retailer': listing['retailer'], 'condition': listing['condition'],
        'old': old, 'new': new, 'drop': drop * 100,
        'url': match.get('product_link') or listing.get('url') or '',
    }


def publish_digest(topic, alerts, now):
    unique = {a['listingId']: a for a in alerts}
    lines = [f'Best2Buy price alerts | {now}',
             'Shared alerts across all monitored products.', '']
    for a in sorted(unique.values(), key=lambda a: a['drop'], reverse=True):
        lines.extend([
            f"{a['product']} | {a['retailer']} | {a['condition']}",
            f"${a['old']:.2f} -> ${a['new']:.2f} ({a['drop']:.1f}% drop)",
            f"Potential savings: ${a['old'] - a['new']:.2f}",
            # Email apps cut a link at the first space, so encode it.
            requote_uri(a['url']), '',
        ])
    message = '\n'.join(lines)
    # SNS message size limit is 256 KiB. Keep one digest even for large catalogs.
    if len(message.encode('utf-8')) > 250_000:
        message = message.encode('utf-8')[:249_900].decode('utf-8', errors='ignore') + '\n[Digest truncated]'
    return boto3.client('sns').publish(TopicArn=topic, Subject='Best2Buy | Price drop alerts', Message=message)
