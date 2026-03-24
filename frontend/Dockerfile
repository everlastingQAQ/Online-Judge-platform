# Development-friendly frontend container using Vite dev server.
FROM node:20-alpine

WORKDIR /app

# Install dependencies first to leverage Docker layer caching.
COPY package.json package-lock.json* ./
RUN npm install

# Copy the rest of the frontend source.
COPY . .

EXPOSE 5173

# Run Vite in host-exposed mode for local and LAN access.
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
