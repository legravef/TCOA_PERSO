FROM openjdk:8-jre
COPY target/app.jar /app.jar
CMD ["java", "-jar", "/app.jar"]
