#!/bin/bash

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Starting Collaborative Editor${NC}\n"

# Start Docker containers
echo -e "${YELLOW}📦 Starting Docker containers...${NC}"
docker-compose up -d

# Wait for services to be healthy
echo -e "${YELLOW}⏳ Waiting for services to be ready...${NC}"
sleep 5

# Check if containers are running
if docker-compose ps | grep -q "Up"; then
  echo -e "${GREEN}✅ Docker containers started${NC}"
else
  echo -e "${YELLOW}⚠️  Docker containers may not be fully ready${NC}"
fi

# Start Next.js dev server
echo -e "${YELLOW}🔥 Starting Next.js dev server...${NC}"
npm run dev
