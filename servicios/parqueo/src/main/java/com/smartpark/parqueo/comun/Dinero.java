package com.smartpark.parqueo.comun;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class Dinero {

    private Dinero() {}

    /** Two decimals, for messages and the audit trail. */
    public static String texto(BigDecimal monto) {
        return monto.setScale(2, RoundingMode.HALF_UP).toPlainString();
    }
}
