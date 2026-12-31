FROM node:22-alpine

WORKDIR /app

# Install dependencies first to leverage Docker layer caching
COPY package*.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

# Copy Prisma schema and generate client before copying the rest of the source
COPY prisma ./prisma/
RUN npx prisma generate

# Copy remaining source files with proper ownership for the non-root user
COPY --chown=node:node . .

# Ensure node_modules is also owned by the non-root node user
RUN chown -R node:node /app/node_modules

USER node

EXPOSE 8000

CMD ["npm", "run", "dev"]
