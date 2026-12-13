# Adaptador opcional de Hyperledger Besu (no incluido en la demo)

La demo funciona **solo con el libro mayor simulado** (`LEDGER_ADAPTER=mock`): ninguna
transacción es real. Esta carpeta documenta cómo se sustituiría por una red Besu permisionada
sin tocar el resto de la aplicación.

## Qué se anclaría

Solo la raíz Merkle de cada lote de compromisos (`bytes32`) y el número de hojas. Nunca datos
personales, contenido de credenciales, evidencias ni nonces. Ver `AnchorRegistry.sol`.

## Pasos para un piloto (fuera del alcance del MVP)

1. Desplegar una red Besu QBFT con al menos 4 nodos validadores operados por entidades
   distintas (resistencia a fallos bizantinos: `n ≥ 3f + 1`), con permisos de nodo y de cuenta.
2. Compilar y desplegar `AnchorRegistry.sol` (p. ej. con Foundry o Hardhat) y autorizar la cuenta
   del servicio de anclaje con `setAnchorer`.
3. Implementar `BesuLedger` en `src/server/ledger/` cumpliendo `LedgerPort`
   (`anchorBatch`, `getReceipt`, `verifyProof`, `health`) con un cliente JSON-RPC (p. ej. `viem`),
   gestionando nonces, reintentos y confirmaciones; las claves deben residir en un KMS/HSM.
4. Registrar el adaptador en `src/server/ledger/index.ts` y arrancar con `LEDGER_ADAPTER=besu`.
   Hoy cualquier valor distinto de `mock` produce un error explícito.
5. Mantener la cola transaccional (outbox) y la conciliación (`/admin/ledger`): el contrato
   rechaza raíces duplicadas (`AlreadyAnchored`), por lo que los reintentos son idempotentes.

## Límites

- El contrato no está auditado.
- Anclar demuestra que un compromiso existía en un momento dado; **no** demuestra que el
  contenido de la credencial sea verdadero.
- La gobernanza de la red (alta/baja de validadores, claves, incidentes) es un requisito previo.
