FROM eclipse-temurin:8-jre-focal
COPY target/app.jar /app.jar
CMD ["java", "-jar", "/app.jar"]
