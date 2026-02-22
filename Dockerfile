# Stage 1: Build
FROM node:18-alpine AS builder

WORKDIR /app

# Copiar package.json y package-lock.json
COPY package*.json ./

# Instalar dependencias en build
RUN npm ci --only=production

# Stage 2: Runtime
FROM node:18-alpine

LABEL maintainer="Your Team"
LABEL description="Mercado Pago Payment API - Node.js Express application"
LABEL version="1.0.0"

WORKDIR /app

# Instalar dumb-init para manejar signals correctamente
RUN apk add --no-cache dumb-init

# Crear usuario no-root para seguridad
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copiar node_modules desde builder
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules

# Copiar código de la aplicación
COPY --chown=nodejs:nodejs . .

# Crear directorios necesarios con permisos correctos
RUN mkdir -p /app/logs /app/data /app/backups && \
    chown -R nodejs:nodejs /app/logs /app/data /app/backups

# Cambiar a usuario no-root
USER nodejs

# Exponer puerto
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Usar dumb-init para evitar problemas con señales
ENTRYPOINT ["dumb-init", "--"]

# Comando por defecto
CMD ["npm", "start"]
