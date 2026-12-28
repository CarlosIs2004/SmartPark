package com.smartpark.parqueo.acceso;

import java.util.List;
import java.util.UUID;

/** Caller of an attendant route, as Identidad describes it. */
public record Encargado(UUID idUsuario, String username, List<String> roles) {}
