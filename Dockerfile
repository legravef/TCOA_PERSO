FROM eclipse-temurin:19-jre-focal
COPY target/app.jar /app.jar
CMD ["java", "-jar", "/app.jar"]
