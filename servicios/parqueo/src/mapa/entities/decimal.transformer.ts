/** PostgreSQL returns DECIMAL as text; the API exposes numbers. */
export const decimalANumero = {
  to: (valor: number) => valor,
  from: (valor: string) => Number(valor),
};
