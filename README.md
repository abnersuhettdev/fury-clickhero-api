# FURY Click Hero API - Desafio Tecnico

Mini-API em Node.js + TypeScript para processar webhook de violacao de anuncios com fila BullMQ e Redis.

## Requisitos atendidos

- Node.js + TypeScript
- Validacao de payload com Zod (400 com detalhes)
- Enfileiramento de job `takedown` com BullMQ
- Worker com chamada HTTP externa para `https://jsonplaceholder.typicode.com/posts/1`
- Tratamento de sucesso (2xx) e falha (4xx/5xx/timeout)
- Retry automatico com backoff exponencial (maximo 3 tentativas)
- Idempotencia por `adId + tenantId` para evitar jobs simultaneos
- Endpoint `GET /jobs/:id` para consultar estado do job

## Stack

- Express
- Zod
- BullMQ
- Redis
- Axios

## Como rodar

1. Instale dependencias:

```bash
npm install
```

2. Suba o Redis:

```bash
docker compose up -d
```

3. Crie o arquivo de ambiente:

```bash
copy .env.example .env
```

4. Rode a API:

```bash
npm run dev
```

5. Em outro terminal, rode o worker:

```bash
npm run worker:dev
```

## Endpoints

### POST /webhook/violation

Payload esperado:

```json
{
  "adId": "string",
  "tenantId": "string",
  "violationType": "PROHIBITED_TERM | BRAND_VIOLATION | COMPLIANCE_FAIL",
  "severity": "LOW | MEDIUM | HIGH | CRITICAL",
  "detectedAt": "2026-05-21T15:32:10.000Z"
}
```

Exemplo de chamada:

```bash
curl -X POST http://localhost:3000/webhook/violation \
  -H "Content-Type: application/json" \
  -d '{
    "adId": "ad-123",
    "tenantId": "tenant-001",
    "violationType": "BRAND_VIOLATION",
    "severity": "HIGH",
    "detectedAt": "2026-05-21T15:32:10.000Z"
  }'
```

Resposta de sucesso (`202`):

```json
{
  "message": "Violation accepted for processing",
  "jobId": "<uuid>",
  "deduplicated": false
}
```

Se o mesmo `adId + tenantId` for enviado enquanto o job anterior ainda esta em processamento, a resposta retorna o mesmo `jobId` com `deduplicated: true`.

### GET /jobs/:id

Exemplo:

```bash
curl http://localhost:3000/jobs/<jobId>
```

Resposta:

```json
{
  "jobId": "<jobId>",
  "status": "completed",
  "attempts": 1,
  "result": {
    "success": true,
    "httpStatus": 200,
    "processedAt": "2026-05-21T15:35:00.000Z"
  },
  "error": null
}
```

## Scripts

- `npm run dev`: inicia API em modo desenvolvimento
- `npm run worker:dev`: inicia worker em modo desenvolvimento
- `npm run build`: compila TypeScript
- `npm run start`: executa API compilada
- `npm run worker`: executa worker compilado
- `npm run typecheck`: valida tipagem sem gerar build
