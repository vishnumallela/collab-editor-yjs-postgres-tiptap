#!/bin/bash

# Colors for output
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}🛑 Stopping Collaborative Editor${NC}\n"

# Stop Docker containers
echo -e "${YELLOW}📦 Stopping Docker containers...${NC}"
docker-compose down

echo -e "${RED}✅ All services stopped${NC}"
