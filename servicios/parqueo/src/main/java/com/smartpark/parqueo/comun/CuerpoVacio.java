package com.smartpark.parqueo.comun;

import java.lang.reflect.Type;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.RequestBodyAdviceAdapter;
import tools.jackson.databind.json.JsonMapper;

/** A request without a body counts as {}: the validation decides if that is enough. */
@RestControllerAdvice
class CuerpoVacio extends RequestBodyAdviceAdapter {

    private final JsonMapper json;

    CuerpoVacio(JsonMapper json) {
        this.json = json;
    }

    @Override
    public boolean supports(
            MethodParameter parametro, Type tipo, Class<? extends HttpMessageConverter<?>> convertidor) {
        return true;
    }

    @Override
    public Object handleEmptyBody(
            Object cuerpo,
            HttpInputMessage entrada,
            MethodParameter parametro,
            Type tipo,
            Class<? extends HttpMessageConverter<?>> convertidor) {
        return json.readValue("{}", json.constructType(tipo));
    }
}
