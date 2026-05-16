"""
PhoneBooth Test Suite
Tests for rooms, WebSocket signaling, and API endpoints
"""
import pytest
import json
from fastapi.testclient import TestClient
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from server import app

client = TestClient(app)


def test_health_check():
    """Test health endpoint"""
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_create_room():
    """Test room creation"""
    response = client.post("/api/room/create")
    assert response.status_code == 200
    data = response.json()
    assert "code" in data
    assert len(data["code"]) == 8


def test_check_room():
    """Test room existence check"""
    # Create a room first
    create_response = client.post("/api/room/create")
    room_code = create_response.json()["code"]
    
    # Check if it exists
    response = client.post(f"/api/room/check?code={room_code}")
    assert response.status_code == 200
    assert response.json()["exists"] is True


def test_check_nonexistent_room():
    """Test checking non-existent room"""
    response = client.post("/api/room/check?code=INVALID")
    assert response.status_code == 404


def test_websocket_relay():
    """Test WebSocket message relay between clients"""
    room_code = "TEST123"
    
    with client.websocket_connect(f"/ws/{room_code}/client1") as ws1:
        with client.websocket_connect(f"/ws/{room_code}/client2") as ws2:
            # Send message from client1
            ws1.send_text(json.dumps({"type": "offer", "data": "test_offer"}))
            
            # Client2 should receive it
            data = ws2.receive_text()
            message = json.loads(data)
            assert message["from"] == "client1"
            assert message["payload"]["type"] == "offer"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
