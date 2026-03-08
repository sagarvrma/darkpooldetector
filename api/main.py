import json
import asyncio
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from kafka import KafkaConsumer
import threading

app = FastAPI(title="Dark Pool Detector API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# store connected websocket clients
connected_clients: list[WebSocket] = []

# shared alert queue
alert_queue: asyncio.Queue = None

@app.on_event("startup")
async def startup_event():
    global alert_queue
    alert_queue = asyncio.Queue()
    loop = asyncio.get_event_loop()
    # run kafka consumer in background thread
    thread = threading.Thread(
        target=kafka_consumer_thread,
        args=(loop,),
        daemon=True
    )
    thread.start()
    print("✅ FastAPI started — listening for dark pool alerts...")

def kafka_consumer_thread(loop):
    try:
        consumer = KafkaConsumer(
            'dark-pool-alerts',
            bootstrap_servers='kafka:29092',
            auto_offset_reset='latest',
            value_deserializer=lambda m: json.loads(m.decode('utf-8')),
            consumer_timeout_ms=-1
        )
        print("Kafka consumer was connected to dark-pool-alerts topic")
        for message in consumer:
            alert = message.value
            asyncio.run_coroutine_threadsafe(
                alert_queue.put(alert), loop
            )
    except Exception as e:
        print(f"Kafka consumer error: {e}")

@app.websocket("/ws/alerts")
async def websocket_alerts(websocket: WebSocket):
    await websocket.accept()
    connected_clients.append(websocket)
    print(f"Client connected. Total clients: {len(connected_clients)}")
    try:
        while True:
            try:
                alert = await asyncio.wait_for(alert_queue.get(), timeout=1.0)
                for client in connected_clients.copy():
                    try:
                        await client.send_json(alert)
                    except:
                        connected_clients.remove(client)
            except asyncio.TimeoutError:
                await websocket.send_json({"type": "heartbeat"})
    except WebSocketDisconnect:
        connected_clients.remove(websocket)
        print(f"Client disconnected. Total clients: {len(connected_clients)}")

@app.get("/health")
async def health():
    return {"status": "ok", "connected_clients": len(connected_clients)}

@app.get("/")
async def root():
    return {"message": "Dark Pool Detector API", "websocket": "/ws/alerts"}