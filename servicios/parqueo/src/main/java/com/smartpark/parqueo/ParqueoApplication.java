package com.smartpark.parqueo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class ParqueoApplication {

    public static void main(String[] args) {
        SpringApplication.run(ParqueoApplication.class, args);
    }
}
