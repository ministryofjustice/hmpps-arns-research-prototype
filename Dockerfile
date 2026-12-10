RUN addgroup --gid 1017 --system appgroup \
  && adduser --uid 1017 --system appuser --gid 1017

RUN npm install
RUN apt-get update && \
    apt-get upgrade -y && \
    apt-get install -y make python3

COPY . .

RUN chmod +x start.sh
RUN npm install
RUN chown -R appuser:appgroup /app
USER 1017

RUN chmod +x start.sh

CMD ["./start.sh"]