import { Injectable } from '@angular/core';
import * as bitcoin from 'bitcoinjs-lib';
import { opcodes } from 'bitcoinjs-lib';
import { PLATFORM_CONFIG } from '@app/config/platform.config';

/**
 * Service standalone pour valider les PSBT
 * Vérifie la structure, l'ordre des outputs et les montants
 */
@Injectable({ providedIn: 'root' })
export class PsbtValidatorService {
  /**
   * Valide la structure complète d'un PSBT
   * @param psbtHex PSBT en format hex
   * @returns Résultat de validation avec erreurs éventuelles
   */
  validatePSBT(psbtHex: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    try {
      const psbt = bitcoin.Psbt.fromHex(psbtHex);
      
      // Vérifier inputs
      if (psbt.txInputs.length === 0) {
        errors.push('PSBT has no inputs');
      }

      // Vérifier outputs
      if (psbt.txOutputs.length === 0) {
        errors.push('PSBT has no outputs');
      }

      // Vérifier ordre des outputs
      const outputOrderValidation = this.validateOutputOrder(psbt);
      if (!outputOrderValidation.valid) {
        errors.push(outputOrderValidation.error || 'Invalid output order');
      }

      return {
        valid: errors.length === 0,
        errors
      };
    } catch (error) {
      errors.push(`Failed to parse PSBT: ${error.message}`);
      return {
        valid: false,
        errors
      };
    }
  }

  /**
   * Valide l'ordre strict des outputs
   * OUTPUT 0: OP_RETURN
   * OUTPUT 1: Change (optionnel si < DUST_THRESHOLD)
   * OUTPUT 2: Platform fees
   * @param psbt PSBT à valider
   * @returns Résultat de validation
   */
  validateOutputOrder(psbt: bitcoin.Psbt): { valid: boolean; error?: string } {
    const outputs = psbt.txOutputs;
    
    if (outputs.length < 2) {
      return { valid: false, error: 'PSBT must have at least 2 outputs (OP_RETURN + Fees)' };
    }

    // OUTPUT 0: Doit être OP_RETURN
    const output0 = outputs[0];
    const isOpReturn = output0.script[0] === opcodes.OP_RETURN;
    if (!isOpReturn) {
      return { valid: false, error: 'Output 0 must be OP_RETURN' };
    }
    const output0Value = typeof output0.value === 'bigint' ? output0.value : BigInt(output0.value);
    if (output0Value !== BigInt(0)) {
      return { valid: false, error: 'OP_RETURN output must have value 0' };
    }

    // OUTPUT 1: Change (optionnel) ou Fees
    const output1 = outputs[1];
    const isOpReturn1 = output1.script[0] === opcodes.OP_RETURN;
    if (isOpReturn1) {
      return { valid: false, error: 'Output 1 cannot be OP_RETURN' };
    }

    // Si 2 outputs: OUTPUT 1 = Fees
    // Si 3 outputs: OUTPUT 1 = Change, OUTPUT 2 = Fees
    if (outputs.length === 2) {
      // OUTPUT 1 doit être les fees
      const output1Value = typeof output1.value === 'bigint' ? Number(output1.value) : output1.value;
      if (output1Value !== PLATFORM_CONFIG.FEE_AMOUNT) {
        return { valid: false, error: `Output 1 must be platform fees (${PLATFORM_CONFIG.FEE_AMOUNT} sats)` };
      }
    } else if (outputs.length === 3) {
      // OUTPUT 1 = Change, OUTPUT 2 = Fees
      const output2 = outputs[2];
      const output2Value = typeof output2.value === 'bigint' ? Number(output2.value) : output2.value;
      if (output2Value !== PLATFORM_CONFIG.FEE_AMOUNT) {
        return { valid: false, error: `Output 2 must be platform fees (${PLATFORM_CONFIG.FEE_AMOUNT} sats)` };
      }
      if (output1.value < PLATFORM_CONFIG.DUST_THRESHOLD) {
        return { valid: false, error: `Change output must be at least ${PLATFORM_CONFIG.DUST_THRESHOLD} sats (dust threshold)` };
      }
    } else {
      return { valid: false, error: 'PSBT must have 2 or 3 outputs (OP_RETURN + [Change] + Fees)' };
    }

    return { valid: true };
  }

  /**
   * Valide les montants de la transaction
   * @param psbt PSBT à valider
   * @param expectedFee Frais attendus en satoshis
   * @returns Résultat de validation
   */
  validateAmounts(psbt: bitcoin.Psbt, expectedFee: number): { valid: boolean; error?: string } {
    // Calculer total inputs
    let totalInput = 0n;
    for (const input of psbt.data.inputs) {
      if (input.witnessUtxo) {
        totalInput += BigInt(input.witnessUtxo.value);
      } else if (input.nonWitnessUtxo) {
        // Pour non-witness, on devrait extraire la valeur depuis la transaction
        // Pour simplifier, on suppose que witnessUtxo est toujours présent
      }
    }

    // Calculer total outputs
    let totalOutput = 0n;
    for (const output of psbt.txOutputs) {
      totalOutput += BigInt(output.value);
    }

    // Vérifier que inputs >= outputs (fees incluses)
    if (totalInput < totalOutput) {
      return { valid: false, error: 'Total inputs less than total outputs' };
    }

    // Vérifier que les fees calculées sont cohérentes
    const actualFee = Number(totalInput - totalOutput);
    const feeDifference = Math.abs(actualFee - expectedFee);
    if (feeDifference > 10) { // Tolérance de 10 sats
      return { valid: false, error: `Fee mismatch. Expected: ${expectedFee}, Actual: ${actualFee}` };
    }

    return { valid: true };
  }
}

