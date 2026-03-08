import json
import time
import random
from datetime import datetime
from kafka import KafkaProducer

# realistic tickers to simulate
TICKERS = ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'TSLA', 'META', 'JPM', 'SPY', 'QQQ']

# baseline average volumes per ticker (shares per trade)
BASELINE_VOLUME = {
    'AAPL': 500, 'MSFT': 400, 'NVDA': 300, 'GOOGL': 200, 'AMZN': 250,
    'TSLA': 600, 'META': 350, 'JPM': 450, 'SPY': 1000, 'QQQ': 800
}

# simulated price ranges
PRICE_RANGE = {
    'AAPL': (170, 200), 'MSFT': (380, 420), 'NVDA': (800, 950),
    'GOOGL': (140, 165), 'AMZN': (175, 195), 'TSLA': (170, 250),
    'META': (480, 530), 'JPM': (190, 215), 'SPY': (510, 540), 'QQQ': (430, 460)
}

def generate_trade():
    ticker = random.choice(TICKERS)
    base_vol = BASELINE_VOLUME[ticker]
    price_low, price_high = PRICE_RANGE[ticker]

    # 5% chance of a dark pool style block trade (massive volume spike)
    is_dark_pool_signal = random.random() < 0.05

    if is_dark_pool_signal:
        volume = random.randint(base_vol * 10, base_vol * 50)  # 10x-50x normal
        trade_type = 'BLOCK'
    else:
        volume = random.randint(int(base_vol * 0.5), int(base_vol * 2))
        trade_type = 'NORMAL'

    return {
        'ticker': ticker,
        'price': round(random.uniform(price_low, price_high), 2),
        'volume': volume,
        'trade_type': trade_type,
        'timestamp': datetime.utcnow().isoformat(),
        'exchange': random.choice(['DARK_POOL', 'NYSE', 'NASDAQ']) if is_dark_pool_signal else random.choice(['NYSE', 'NASDAQ']),
    }

def main():
    print("Connecting to Kafka...")
    producer = KafkaProducer(
        bootstrap_servers='localhost:9092',
        value_serializer=lambda v: json.dumps(v).encode('utf-8')
    )
    print("Connected! Streaming trade data...\n")

    while True:
        trade = generate_trade()
        producer.send('market-trades', value=trade)

        # colour code output in terminal
        if trade['trade_type'] == 'BLOCK':
            print(f"🚨 BLOCK TRADE  | {trade['ticker']} | ${trade['price']} | Vol: {trade['volume']:,} | {trade['exchange']}")
        else:
            print(f"   normal trade | {trade['ticker']} | ${trade['price']} | Vol: {trade['volume']:,}")

        time.sleep(random.uniform(0.1, 0.5))  # simulate real trade frequency

if __name__ == '__main__':
    main()