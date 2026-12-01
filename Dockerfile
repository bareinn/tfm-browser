FROM debian:stable-slim

RUN apt-get update && \
    apt-get install -y --no-install-recommends websockify nodejs

WORKDIR /app

COPY . .

EXPOSE 8000 3000

CMD ["sh", "-c", "websockify 0.0.0.0:8000 --token-plugin TokenFile --token-source proxypaths & exec node server.js 0.0.0.0"]
