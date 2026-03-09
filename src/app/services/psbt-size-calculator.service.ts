import { Injectable } from '@angular/core';
import { detectAddressType, AddressType } from '@app/shared/address-utils';
import { StateService } from '@app/services/state.service';
import { TxWeightEstimator, VSize } from '@app/shared/utils/psbt-size-calculator';

/**
 * Service modulaire pour calculer la taille des transactions PSBT
 * Utilise TxWeightEstimator de manière modulaire et standalone
 */
@Injectable({ providedIn: 'root' })
export class PsbtSizeCalculatorService {
  constructor(private stateService: StateService) {}

  /**
   * Détecte le type d'adresse Bitcoin
   * @param address Adresse Bitcoin
   * @returns Type d'adresse détecté
   */
  detectAddressType(address: string): AddressType {
    const network = this.stateService.network || 'mainnet';
    return detectAddressType(address, network);
  }

  /**
   * Obtient la taille d'un input selon le type d'adresse
   * @param addressType Type d'adresse
   * @returns Taille en bytes
   */
  getInputSizeForAddressType(addressType: AddressType): number {
    switch (addressType) {
      case 'v1_p2tr':
        // P2TR: ~58 bytes base + witness (64 + 1)
        return 58;
      case 'v0_p2wpkh':
        // P2WPKH: ~68 bytes base + witness (1 + 73 + 33)
        return 68;
      case 'v0_p2wsh':
      case 'p2sh': // Nested segwit traité comme P2WSH
        // P2WSH: Variable, utiliser estimation moyenne ~90 bytes
        return 90;
      case 'p2pkh':
        // P2PKH: ~148 bytes (scriptSig inclus)
        return 148;
      default:
        // Par défaut, utiliser P2WPKH
        console.warn('[PsbtSizeCalculator] Unknown address type:', addressType, ', using P2WPKH size');
        return 68;
    }
  }

  /**
   * Obtient la taille d'un output selon le type d'adresse
   * @param addressType Type d'adresse
   * @returns Taille en bytes
   */
  getOutputSizeForAddressType(addressType: AddressType): number {
    switch (addressType) {
      case 'v1_p2tr':
        // P2TR: 43 bytes (8 value + 1 varint + 1 + 32)
        return 43;
      case 'v0_p2wpkh':
        // P2WPKH: 31 bytes (8 value + 1 varint + 1 + 20)
        return 31;
      case 'v0_p2wsh':
      case 'p2sh': // Nested segwit traité comme P2WSH
        // P2WSH: 43 bytes (8 value + 1 varint + 1 + 32)
        return 43;
      case 'p2pkh':
        // P2PKH: 34 bytes (8 value + 1 varint + 25 script)
        return 34;
      default:
        // Par défaut, utiliser P2WPKH
        console.warn('[PsbtSizeCalculator] Unknown address type:', addressType, ', using P2WPKH size');
        return 31;
    }
  }

  /**
   * Estime la taille d'un OP_RETURN script
   * Bitcoin v30 supporte jusqu'à 4 Mo, pas de limite
   * @param message Message à encoder
   * @returns Taille en bytes (OP_RETURN + varint + message)
   */
  estimateOpReturnSize(message: string): number {
    if (!message) {
      return 0;
    }
    
    // OP_RETURN (1 byte) + varint pour la taille (1-9 bytes) + message
    const messageBytes = Buffer.from(message, 'utf8').length;
    const varIntSize = this.getVarIntSize(messageBytes);
    
    return 1 + varIntSize + messageBytes;
  }

  /**
   * Estime la taille d'un script STONES (OP_RETURN + OP_PUSHNUM_13)
   * @returns Taille en bytes
   */
  estimateStonesSize(): number {
    // OP_RETURN (1) + OP_PUSHNUM_13 (1) = 2 bytes
    return 2;
  }

  /**
   * Estime la taille virtuelle (vsize) d'une transaction
   * @param inputCount Nombre d'inputs
   * @param inputAddressType Type d'adresse des inputs
   * @param outputCount Nombre d'outputs (hors OP_RETURN)
   * @param outputAddressTypes Types d'adresses des outputs
   * @param opReturnSize Taille de l'OP_RETURN en bytes
   * @returns VSize avec méthode fee()
   */
  estimateTransactionVSize(
    inputCount: number,
    inputAddressType: AddressType,
    outputCount: number,
    outputAddressTypes: AddressType[],
    opReturnSize: number
  ): VSize {
    const estimator = TxWeightEstimator.create();

    // Ajouter inputs selon le type
    for (let i = 0; i < inputCount; i++) {
      switch (inputAddressType) {
        case 'v1_p2tr':
          estimator.addKeySpendInput(true);
          break;
        case 'v0_p2wpkh':
          // P2WPKH: witness input, utiliser addP2AInput pour witness simple
          // Note: addP2PKHInput est pour P2PKH legacy, pas P2WPKH
          // Pour P2WPKH, on doit utiliser une méthode qui ajoute witness
          // Utiliser addP2AInput qui est plus générique
          estimator.addP2AInput();
          estimator.hasWitness = true;
          estimator.inputWitnessSize += 1 + 73 + 33; // witness stack pour P2WPKH
          break;
        case 'v0_p2wsh':
        case 'p2sh':
          // P2WSH: utiliser addTapscriptInput avec valeurs par défaut
          estimator.addTapscriptInput(64, 32, 33);
          break;
        case 'p2pkh':
          estimator.addP2PKHInput();
          break;
        default:
          estimator.addP2PKHInput(); // Par défaut
      }
    }

    // Ajouter outputs selon le type
    for (let i = 0; i < outputCount; i++) {
      const outputType = outputAddressTypes[i] || outputAddressTypes[0];
      switch (outputType) {
        case 'v1_p2tr':
          estimator.addP2TROutput();
          break;
        case 'v0_p2wpkh':
        case 'v0_p2wsh':
        case 'p2sh':
        case 'p2pkh':
        default:
          estimator.addP2WKHOutput(); // Par défaut
          break;
      }
    }

    // Ajouter taille OP_RETURN
    // OP_RETURN est un output spécial, ajouter sa taille manuellement
    const baseVSize = estimator.vsize();
    const opReturnVSize = Math.ceil(opReturnSize / 4); // OP_RETURN compte en base size
    
    return {
      value: baseVSize.value + BigInt(opReturnVSize),
      fee: (feeRate: bigint) => (baseVSize.value + BigInt(opReturnVSize)) * feeRate,
    };
  }

  /**
   * Calcule les frais en fonction de la vsize et du fee rate
   * @param vsize Taille virtuelle
   * @param feeRate Fee rate en sat/vB
   * @returns Frais en satoshis
   */
  calculateFee(vsize: VSize, feeRate: number): bigint {
    return vsize.fee(BigInt(feeRate));
  }

  /**
   * Calcule la taille d'un varint
   * @param n Nombre
   * @returns Taille en bytes
   */
  private getVarIntSize(n: number): number {
    if (n < 0xfd) return 1;
    if (n < 0xffff) return 3;
    if (n < 0xffffffff) return 5;
    return 9;
  }
}

