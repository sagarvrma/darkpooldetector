import { useState, useEffect, useRef } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from "recharts";

const TICKERS = ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'TSLA', 'META', 'JPM', 'SPY', 'QQQ'];

const SIGNAL_COLORS = {
  DARK_POOL_ALERT: '#ff3e3e',
  SUSPICIOUS: '#ffaa00',
  NORMAL: '#00ff88',
};

function generateMockTrade() {
  const ticker = TICKERS[Math.floor(Math.random() * TICKERS.length)];
  const isDark = Math.random() < 0.05;
  return {
    ticker,
    price: (100 + Math.random() * 900).toFixed(2),
    volume: isDark ? Math.floor(Math.random() * 50000 + 10000) : Math.floor(Math.random() * 2000 + 100),
    signal: isDark ? (Math.random() < 0.5 ? 'DARK_POOL_ALERT' : 'SUSPICIOUS') : 'NORMAL',
    exchange: isDark ? 'DARK_POOL' : (Math.random() < 0.5 ? 'NYSE' : 'NASDAQ'),
    timestamp: new Date().toISOString(),
    id: Math.random().toString(36).slice(2),
  };
}

function generateMockAlert() {
  const ticker = TICKERS[Math.floor(Math.random() * TICKERS.length)];
  return {
    ticker,
    total_volume: Math.floor(Math.random() * 80000 + 20000),
    avg_price: (100 + Math.random() * 900).toFixed(2),
    trade_count: Math.floor(Math.random() * 50 + 5),
    signal: Math.random() < 0.6 ? 'DARK_POOL_ALERT' : 'SUSPICIOUS',
    window_start: new Date(Date.now() - 30000).toISOString(),
    window_end: new Date().toISOString(),
    id: Math.random().toString(36).slice(2),
  };
}

export default function App() {
  const [trades, setTrades] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [volumeData, setVolumeData] = useState([]);
  const [tickerActivity, setTickerActivity] = useState({});
  const [connected, setConnected] = useState(false);
  const [wsStatus, setWsStatus] = useState('connecting');
  const feedRef = useRef(null);
  const wsRef = useRef(null);

  // try websocket, fall back to mock data
  useEffect(() => {
    let mockInterval;

    const startMockData = () => {
      setWsStatus('demo');
      mockInterval = setInterval(() => {
        const trade = generateMockTrade();
        setTrades(prev => [trade, ...prev].slice(0, 100));

        setVolumeData(prev => {
          const now = new Date().toLocaleTimeString();
          const newPoint = { time: now, volume: parseInt(trade.volume) };
          return [...prev, newPoint].slice(-30);
        });

        setTickerActivity(prev => ({
          ...prev,
          [trade.ticker]: (prev[trade.ticker] || 0) + parseInt(trade.volume),
        }));

        if (trade.signal !== 'NORMAL') {
          const alert = {
            ...trade,
            total_volume: trade.volume,
            avg_price: trade.price,
            trade_count: Math.floor(Math.random() * 20 + 1),
          };
          setAlerts(prev => [alert, ...prev].slice(0, 20));
        }
      }, 300);
    };

    try {
      const ws = new WebSocket('ws://localhost:8000/ws/alerts');
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setWsStatus('live');
        clearInterval(mockInterval);
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'heartbeat') return;
        setAlerts(prev => [{ ...data, id: Math.random().toString(36).slice(2) }, ...prev].slice(0, 20));
        setVolumeData(prev => {
          const now = new Date().toLocaleTimeString();
          return [...prev, { time: now, volume: data.total_volume }].slice(-30);
        });
        setTickerActivity(prev => ({
          ...prev,
          [data.ticker]: (prev[data.ticker] || 0) + data.total_volume,
        }));
      };

      ws.onerror = () => startMockData();
      ws.onclose = () => { setConnected(false); startMockData(); };

      setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) startMockData();
      }, 2000);
    } catch {
      startMockData();
    }

    // always stream mock trades to the feed
    const tradeInterval = setInterval(() => {
      const trade = generateMockTrade();
      setTrades(prev => [trade, ...prev].slice(0, 100));
    }, 250);

    return () => {
      clearInterval(mockInterval);
      clearInterval(tradeInterval);
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = 0;
  }, [trades]);

  const tickerChartData = Object.entries(tickerActivity)
    .map(([ticker, volume]) => ({ ticker, volume }))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 10);

  return (
    <div style={{
      background: '#080c0f',
      minHeight: '100vh',
      color: '#c8d8e8',
      fontFamily: '"Share Tech Mono", "Courier New", monospace',
      padding: '0',
      overflow: 'hidden',
    }}>
      {/* font import */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Orbitron:wght@700;900&display=swap');
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0d1117; }
        ::-webkit-scrollbar-thumb { background: #1e3a2f; border-radius: 2px; }
        @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.3; } }
        @keyframes slideIn { from { transform: translateX(-10px); opacity:0; } to { transform: translateX(0); opacity:1; } }
        @keyframes alertFlash { 0% { border-color: #ff3e3e; box-shadow: 0 0 20px #ff3e3e44; } 100% { border-color: #ff3e3e44; box-shadow: none; } }
        .alert-card { animation: alertFlash 1s ease-out forwards; }
        .trade-row { animation: slideIn 0.2s ease-out; }
      `}</style>

      {/* header */}
      <div style={{
        borderBottom: '1px solid #1a2a1a',
        padding: '12px 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'linear-gradient(90deg, #080c0f, #0a1a0f)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            fontFamily: '"Orbitron", monospace',
            fontSize: '18px',
            fontWeight: 900,
            color: '#00ff88',
            letterSpacing: '3px',
            textShadow: '0 0 20px #00ff8866',
          }}>
            ◈ DARK POOL DETECTOR
          </div>
          <div style={{ fontSize: '11px', color: '#456', letterSpacing: '2px' }}>
            REAL-TIME INSTITUTIONAL FLOW ANALYSIS
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', fontSize: '11px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{
              width: '8px', height: '8px', borderRadius: '50%',
              background: wsStatus === 'live' ? '#00ff88' : wsStatus === 'demo' ? '#ffaa00' : '#ff3e3e',
              animation: 'pulse 1.5s infinite',
              boxShadow: `0 0 8px ${wsStatus === 'live' ? '#00ff88' : '#ffaa00'}`,
            }} />
            <span style={{ color: wsStatus === 'live' ? '#00ff88' : '#ffaa00' }}>
              {wsStatus === 'live' ? 'LIVE FEED' : wsStatus === 'demo' ? 'DEMO MODE' : 'CONNECTING'}
            </span>
          </div>
          <div style={{ color: '#456' }}>{new Date().toLocaleTimeString()} EST</div>
        </div>
      </div>

      {/* main grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gridTemplateRows: 'auto 1fr', gap: '0', height: 'calc(100vh - 53px)' }}>

        {/* left column */}
        <div style={{ display: 'flex', flexDirection: 'column', borderRight: '1px solid #1a2a1a', overflow: 'hidden' }}>

          {/* volume chart */}
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #1a2a1a' }}>
            <div style={{ fontSize: '11px', color: '#456', letterSpacing: '2px', marginBottom: '10px' }}>
              ▸ VOLUME STREAM — 30s WINDOW
            </div>
            <ResponsiveContainer width="100%" height={100}>
              <AreaChart data={volumeData}>
                <defs>
                  <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00ff88" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#00ff88" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" hide />
                <YAxis hide />
                <Tooltip
                  contentStyle={{ background: '#0d1a12', border: '1px solid #1a3a2a', fontSize: '11px', color: '#00ff88' }}
                  formatter={(v) => [v.toLocaleString(), 'VOL']}
                />
                <Area type="monotone" dataKey="volume" stroke="#00ff88" strokeWidth={1.5} fill="url(#volGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* ticker activity bar chart */}
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #1a2a1a' }}>
            <div style={{ fontSize: '11px', color: '#456', letterSpacing: '2px', marginBottom: '10px' }}>
              ▸ TICKER ACTIVITY HEATMAP
            </div>
            <ResponsiveContainer width="100%" height={90}>
              <BarChart data={tickerChartData} barSize={20}>
                <XAxis dataKey="ticker" tick={{ fill: '#567', fontSize: 10, fontFamily: 'Share Tech Mono' }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  contentStyle={{ background: '#0d1a12', border: '1px solid #1a3a2a', fontSize: '11px', color: '#00ff88' }}
                  formatter={(v) => [v.toLocaleString(), 'VOL']}
                />
                <Bar dataKey="volume" radius={[2, 2, 0, 0]}>
                  {tickerChartData.map((entry, i) => (
                    <Cell key={i} fill={i === 0 ? '#ff3e3e' : i < 3 ? '#ffaa00' : '#00ff88'} fillOpacity={0.8} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* live trade feed */}
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '12px 20px', borderBottom: '1px solid #1a2a1a', display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '11px', color: '#456', letterSpacing: '2px' }}>▸ LIVE TRADE FEED</div>
              <div style={{ fontSize: '11px', color: '#234' }}>{trades.length} TRADES CAPTURED</div>
            </div>
            <div ref={feedRef} style={{ flex: 1, overflowY: 'auto', padding: '0' }}>
              {trades.map((trade) => (
                <div key={trade.id} className="trade-row" style={{
                  display: 'grid',
                  gridTemplateColumns: '80px 80px 100px 1fr 100px',
                  padding: '5px 20px',
                  borderBottom: '1px solid #0d1a12',
                  fontSize: '12px',
                  background: trade.signal !== 'NORMAL' ? 'rgba(255,62,62,0.04)' : 'transparent',
                  color: trade.signal === 'DARK_POOL_ALERT' ? '#ff3e3e' : trade.signal === 'SUSPICIOUS' ? '#ffaa00' : '#4a7a5a',
                }}>
                  <span style={{ color: '#c8d8e8', fontWeight: 'bold' }}>{trade.ticker}</span>
                  <span>${trade.price}</span>
                  <span>{parseInt(trade.volume).toLocaleString()}</span>
                  <span style={{ color: '#345' }}>{trade.exchange}</span>
                  <span style={{ color: SIGNAL_COLORS[trade.signal], fontSize: '10px', textAlign: 'right' }}>
                    {trade.signal !== 'NORMAL' ? `⚠ ${trade.signal}` : '·'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* right column — alerts */}
        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #1a2a1a', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '11px', color: '#456', letterSpacing: '2px' }}>▸ DETECTION ALERTS</div>
            <div style={{
              background: '#ff3e3e22',
              border: '1px solid #ff3e3e44',
              color: '#ff3e3e',
              fontSize: '10px',
              padding: '2px 8px',
              borderRadius: '2px',
            }}>{alerts.filter(a => a.signal === 'DARK_POOL_ALERT').length} CRITICAL</div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
            {alerts.length === 0 && (
              <div style={{ textAlign: 'center', color: '#234', fontSize: '12px', marginTop: '40px' }}>
                MONITORING...<br />
                <span style={{ fontSize: '10px' }}>AWAITING ANOMALIES</span>
              </div>
            )}
            {alerts.map((alert) => (
              <div key={alert.id} className="alert-card" style={{
                border: `1px solid ${alert.signal === 'DARK_POOL_ALERT' ? '#ff3e3e' : '#ffaa0066'}`,
                borderRadius: '3px',
                padding: '12px',
                marginBottom: '8px',
                background: alert.signal === 'DARK_POOL_ALERT' ? 'rgba(255,62,62,0.06)' : 'rgba(255,170,0,0.06)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{
                    fontFamily: '"Orbitron", monospace',
                    fontSize: '16px',
                    fontWeight: 700,
                    color: '#fff',
                  }}>{alert.ticker}</span>
                  <span style={{
                    fontSize: '10px',
                    color: alert.signal === 'DARK_POOL_ALERT' ? '#ff3e3e' : '#ffaa00',
                    background: alert.signal === 'DARK_POOL_ALERT' ? '#ff3e3e22' : '#ffaa0022',
                    padding: '2px 6px',
                    borderRadius: '2px',
                    letterSpacing: '1px',
                  }}>{alert.signal === 'DARK_POOL_ALERT' ? '⚠ DARK POOL' : '~ SUSPICIOUS'}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '11px' }}>
                  <div>
                    <div style={{ color: '#456', marginBottom: '2px' }}>VOLUME</div>
                    <div style={{ color: '#00ff88' }}>{parseInt(alert.total_volume).toLocaleString()}</div>
                  </div>
                  <div>
                    <div style={{ color: '#456', marginBottom: '2px' }}>AVG PRICE</div>
                    <div style={{ color: '#c8d8e8' }}>${parseFloat(alert.avg_price).toFixed(2)}</div>
                  </div>
                  <div>
                    <div style={{ color: '#456', marginBottom: '2px' }}>TRADES</div>
                    <div style={{ color: '#c8d8e8' }}>{alert.trade_count}</div>
                  </div>
                  <div>
                    <div style={{ color: '#456', marginBottom: '2px' }}>TIME</div>
                    <div style={{ color: '#c8d8e8' }}>{new Date(alert.timestamp || alert.window_end).toLocaleTimeString()}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* stats footer */}
          <div style={{ borderTop: '1px solid #1a2a1a', padding: '12px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            {[
              { label: 'TOTAL ALERTS', value: alerts.length },
              { label: 'CRITICAL', value: alerts.filter(a => a.signal === 'DARK_POOL_ALERT').length },
              { label: 'SUSPICIOUS', value: alerts.filter(a => a.signal === 'SUSPICIOUS').length },
            ].map(stat => (
              <div key={stat.label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '18px', fontFamily: '"Orbitron", monospace', color: '#00ff88' }}>{stat.value}</div>
                <div style={{ fontSize: '9px', color: '#345', letterSpacing: '1px' }}>{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}