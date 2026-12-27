package com.smartpark.parqueo.comun;

import java.math.BigDecimal;
import java.time.Instant;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.MapperFeature;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;
import tools.jackson.databind.cfg.CoercionAction;
import tools.jackson.databind.cfg.CoercionInputShape;
import tools.jackson.databind.module.SimpleModule;
import tools.jackson.databind.type.LogicalType;

/** JSON as the web already reads it: plain numbers and UTC times with milliseconds. */
@Configuration
class JsonConfig {

    @Bean
    JsonMapperBuilderCustomizer formatoDeLaApi() {
        var formato = new SimpleModule("formato-api")
                .addSerializer(Instant.class, new ValueSerializer<Instant>() {
                    @Override
                    public void serialize(Instant valor, JsonGenerator json, SerializationContext contexto) {
                        json.writeString(Tiempo.texto(valor));
                    }
                })
                .addSerializer(BigDecimal.class, new ValueSerializer<BigDecimal>() {
                    @Override
                    public void serialize(BigDecimal valor, JsonGenerator json, SerializationContext contexto) {
                        json.writeNumber(new BigDecimal(valor.stripTrailingZeros().toPlainString()));
                    }
                });
        // A text is not a number, nor the other way round: wrong types are a 400.
        return json -> json.addModule(formato)
                .disable(MapperFeature.ALLOW_COERCION_OF_SCALARS)
                .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
                .withCoercionConfigDefaults(
                        todos -> todos.setCoercion(CoercionInputShape.EmptyString, CoercionAction.Fail))
                .withCoercionConfig(LogicalType.Textual, textos -> {
                    textos.setCoercion(CoercionInputShape.Integer, CoercionAction.Fail);
                    textos.setCoercion(CoercionInputShape.Float, CoercionAction.Fail);
                    textos.setCoercion(CoercionInputShape.Boolean, CoercionAction.Fail);
                });
    }
}
