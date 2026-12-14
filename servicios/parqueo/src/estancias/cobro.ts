/** RF-09: started fractions between the entry and the cut, times the rate. */
export function calcularCobro(
  entrada: Date,
  corte: Date,
  tarifa: { minutos_fraccion: number; valor_fraccion: number },
) {
  const minutos = (corte.getTime() - entrada.getTime()) / 60_000;
  const fracciones = Math.max(1, Math.ceil(minutos / tarifa.minutos_fraccion));
  return {
    minutos: Math.floor(minutos),
    fracciones,
    total: redondear(fracciones * tarifa.valor_fraccion),
  };
}

/** Whole cents: sums of decimal amounts carry binary rounding errors. */
export const redondear = (monto: number) => Math.round(monto * 100) / 100;
