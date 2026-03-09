#!/bin/bash
# Stop backend and frontend services

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend"

echo "Stopping services..."
echo "===================="

# Stop backend
if [ -f "$BACKEND_DIR/backend.pid" ]; then
    PID=$(cat "$BACKEND_DIR/backend.pid")
    if ps -p $PID > /dev/null 2>&1; then
        kill $PID
        echo "Backend API stopped (PID: $PID)"
    else
        echo "Backend API was not running"
    fi
    rm -f "$BACKEND_DIR/backend.pid"
else
    echo "Backend PID file not found"
fi

# Stop Angular
if [ -f "$PROJECT_DIR/angular-demo.pid" ]; then
    PID=$(cat "$PROJECT_DIR/angular-demo.pid")
    if ps -p $PID > /dev/null 2>&1; then
        kill $PID
        echo "Angular app stopped (PID: $PID)"
    else
        echo "Angular app was not running"
    fi
    rm -f "$PROJECT_DIR/angular-demo.pid"
else
    echo "Angular PID file not found"
fi

# Clean up any remaining processes on ports
echo ""
echo "Cleaning up remaining processes..."

if lsof -ti:3000 > /dev/null 2>&1; then
    lsof -ti:3000 | xargs kill -9 2>/dev/null || true
    echo "Process on port 3000 stopped"
fi

if lsof -ti:4201 > /dev/null 2>&1; then
    lsof -ti:4201 | xargs kill -9 2>/dev/null || true
    echo "Process on port 4201 stopped"
fi

echo ""
echo "All services stopped."
