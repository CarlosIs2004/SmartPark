package com.smartpark.parqueo.comun;

import java.beans.PropertyEditorSupport;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Ids in the URL have to be complete: UUID.fromString also takes "1-1-1-1-1". */
@RestControllerAdvice
class IdDeRuta {

    private static final Pattern FORMATO =
            Pattern.compile("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}");

    @InitBinder
    void aceptarSoloUuid(WebDataBinder enlazador) {
        enlazador.registerCustomEditor(UUID.class, new PropertyEditorSupport() {
            @Override
            public void setAsText(String texto) {
                if (!FORMATO.matcher(texto).matches()) throw new IllegalArgumentException("No es un UUID");
                setValue(UUID.fromString(texto));
            }
        });
    }
}
