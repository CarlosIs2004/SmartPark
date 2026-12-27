# Parqueo service image. Build context: servicios/parqueo
FROM maven:3.9-eclipse-temurin-25 AS compilar
WORKDIR /app
COPY pom.xml ./
RUN mvn -q -B -ntp dependency:go-offline
COPY src ./src
# The tests need nothing but the sources; the contract ones run in the CI.
RUN mvn -q -B -ntp package

FROM eclipse-temurin:25-jre-alpine
ENV PORT=3001 JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75
WORKDIR /app
RUN adduser -S -D -H parqueo
COPY --from=compilar /app/target/parqueo.jar ./parqueo.jar
USER parqueo
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --start-interval=2s --retries=6 \
  CMD wget -q -O /dev/null "http://127.0.0.1:$PORT/mapa" || exit 1
CMD ["java", "-jar", "parqueo.jar"]
