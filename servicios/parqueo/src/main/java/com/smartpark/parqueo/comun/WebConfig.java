package com.smartpark.parqueo.comun;

import com.smartpark.parqueo.acceso.ControlDeAcceso;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.config.annotation.ContentNegotiationConfigurer;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
class WebConfig implements WebMvcConfigurer {

    private final ControlDeAcceso acceso;

    WebConfig(ControlDeAcceso acceso) {
        this.acceso = acceso;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registro) {
        registro.addInterceptor(acceso);
    }

    /** Always JSON. Refusing the format would come after the change was saved. */
    @Override
    public void configureContentNegotiation(ContentNegotiationConfigurer formato) {
        formato.ignoreAcceptHeader(true).defaultContentType(MediaType.APPLICATION_JSON);
    }
}
