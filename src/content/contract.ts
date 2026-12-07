/**
 * Contrato de prestação de serviço exibido na etapa de confirmação.
 *
 * ⚠ AGUARDANDO O TEXTO OFICIAL DA ITAFIBRA.
 * Para publicar: cole o texto em `body` (parágrafos separados por linha em
 * branco), defina `version` (ex.: "2026-12-v1") e `available: true`.
 * A partir daí o aceite do contrato passa a ser obrigatório no formulário e
 * a versão aceita fica gravada em cada solicitação.
 */
export const contract: {
  available: boolean;
  version: string | null;
  title: string;
  body: string | null;
} = {
  available: false,
  version: null,
  title: "Contrato de prestação de serviço de internet",
  body: null,
};
