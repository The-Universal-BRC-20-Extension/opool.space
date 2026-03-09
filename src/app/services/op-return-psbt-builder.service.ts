import { Injectable } from '@angular/core';
import * as bitcoin from 'bitcoinjs-lib';
import { networks, initEccLib } from 'bitcoinjs-lib';
import { PsbtSizeCalculatorService } from '@app/services/psbt-size-calculator.service';
import { StateService } from '@app/services/state.service';
import { LaserEyesService } from '@app/services/lasereyes.service';
import { PLATFORM_CONFIG } from '@app/config/platform.config';
import { AddressType } from '@app/shared/address-utils';

// Initialiser la bibliothèque ECC pour Taproot
let eccInitialized = false;
async function initializeEcc() {
  if (eccInitialized) return;
  
  try {
    // @bitcoinerlab/secp256k1 exporte via default
    const secp256k1Module = await import('@bitcoinerlab/secp256k1');
    // Le module exporte via default (cast pour TypeScript)
    const secp256k1 = (secp256k1Module as any).default;
    
    if (!secp256k1) {
      throw new Error('Failed to get secp256k1 from @bitcoinerlab/secp256k1 module');
    }
    
    initEccLib(secp256k1);
    eccInitialized = true;
    console.log('[OpReturnPsbtBuilder] ECC library initialized successfully');
  } catch (error) {
    console.error('[OpReturnPsbtBuilder] Failed to initialize ECC library:', error);
    throw error;
  }
}

/**
 * Interface pour les UTXOs
 */
export interface UTXO {
  txid: string;
  vout: number;
  value: number; // satoshis
  address: string;
  scriptPubKey: string; // Hex-encoded
}

/**
 * Interface pour les inputs de transaction
 */
export interface TransactionInput {
  txid: string;
  vout: number;
  value: number;
  address: string;
  scriptPubKey: string;
}

/**
 * Interface pour les outputs de transaction
 */
export interface TransactionOutput {
  type: 'OP_RETURN' | 'STONES' | 'change' | 'fees';
  address?: string;
  value: number;
}

/**
 * Paramètres pour construire un PSBT OP_RETURN
 */
export interface BuildOpReturnPSBTParams {
  message: string;
  userAddress: string;
  platformFeeAddress: string;
  feeRate: number; // sat/vB
  utxos: UTXO[];
}

/**
 * Paramètres pour construire un PSBT STONES
 */
export interface BuildStonesPSBTParams {
  userAddress: string;
  platformFeeAddress: string;
  feeRate: number;
  utxos: UTXO[];
}

/**
 * Résultat de la construction PSBT
 */
export interface PSBTResult {
  psbtHex: string; // Format hex pour LaserEyes
  fee: number;
  estimatedSize: number;
  inputs: TransactionInput[];
  outputs: TransactionOutput[];
  addressType: AddressType;
}

/**
 * Service standalone pour construire des PSBT OP_RETURN
 * Architecture modulaire et réutilisable
 */
@Injectable({ providedIn: 'root' })
export class OpReturnPsbtBuilderService {
  constructor(
    private sizeCalculator: PsbtSizeCalculatorService,
    private stateService: StateService,
    private laserEyesService: LaserEyesService
  ) {}

  /**
   * Dérive le scriptPubKey à partir de la publicKey du wallet via LaserEyes
   * Utilise la publicKey du store LaserEyes pour construire le script
   * Retourne un Uint8Array pour compatibilité avec bitcoinjs-lib
   */
  private async getScriptPubKeyFromPublicKey(): Promise<Uint8Array> {
    const network = this.getNetwork();
    try {
      // Initialiser ECC si nécessaire (requis pour Taproot)
      await initializeEcc();
      
      // Récupérer la publicKey depuis LaserEyes
      const publicKey = this.laserEyesService.getPublicKey();
      if (!publicKey) {
        throw new Error('No publicKey found in LaserEyes store');
      }

      // Convertir la publicKey hex en Buffer
      let publicKeyBuffer = Buffer.from(publicKey, 'hex');
      
      // Dériver le scriptPubKey selon le type d'adresse
      // Pour P2WPKH (v0_p2wpkh), on utilise payments.p2wpkh
      // Pour P2TR (v1_p2tr), on utilise payments.p2tr
      const address = this.laserEyesService.getAddress();
      if (!address) {
        throw new Error('No address found in LaserEyes store');
      }

      // Détecter le type d'adresse et créer le script approprié
      let scriptOutput: Buffer | Uint8Array;
      if (address.startsWith('bc1p') || address.startsWith('tb1p')) {
        // P2TR (Taproot) - nécessite un x-only public key de 32 bytes
        // Si on reçoit 33 bytes, retirer le préfixe de compression (premier byte)
        if (publicKeyBuffer.length === 33) {
          // Retirer le préfixe de compression (0x02 ou 0x03)
          publicKeyBuffer = publicKeyBuffer.slice(1);
          console.log('[OpReturnPsbtBuilder] Converted 33-byte publicKey to 32-byte x-only for Taproot');
        }
        
        if (publicKeyBuffer.length !== 32) {
          throw new Error(`Invalid Taproot publicKey length: expected 32 bytes, got ${publicKeyBuffer.length}`);
        }
        
        const payment = bitcoin.payments.p2tr({
          pubkey: publicKeyBuffer as any, // Cast pour compatibilité TypeScript
          network
        });
        if (!payment.output) {
          throw new Error('Failed to create P2TR script');
        }
        scriptOutput = payment.output;
      } else if (address.startsWith('bc1') || address.startsWith('tb1')) {
        // P2WPKH (Segwit v0)
        const payment = bitcoin.payments.p2wpkh({
          pubkey: publicKeyBuffer as any, // Cast pour compatibilité TypeScript
          network
        });
        if (!payment.output) {
          throw new Error('Failed to create P2WPKH script');
        }
        scriptOutput = payment.output;
      } else {
        // Fallback: utiliser l'adresse directement
        scriptOutput = bitcoin.address.toOutputScript(address, network);
      }
      // Convertir en Uint8Array (peut être Buffer ou Uint8Array)
      if (scriptOutput instanceof Buffer) {
        return new Uint8Array(scriptOutput);
      }
      return scriptOutput;
    } catch (error) {
      console.error('[OpReturnPsbtBuilder] Failed to get scriptPubKey from publicKey:', error);
      // Fallback: utiliser l'adresse si la publicKey échoue
      const address = this.laserEyesService.getAddress();
      if (address) {
        try {
          const script = bitcoin.address.toOutputScript(address, network);
          return new Uint8Array(script);
        } catch (fallbackError) {
          throw new Error(`Failed to derive scriptPubKey: ${fallbackError}`);
        }
      }
      throw error;
    }
  }

  /**
   * Construit un PSBT pour mint un message OP_RETURN
   * @param params Paramètres de construction
   * @returns PSBT en format hex
   */
  async buildOpReturnPSBT(params: BuildOpReturnPSBTParams): Promise<PSBTResult> {
    // Initialiser ECC dès le début (requis pour Taproot dans inputs ET outputs)
    await initializeEcc();
    
    const network = this.getNetwork();
    
    // 1. Détecter type d'adresse utilisateur
    const userAddressType = this.sizeCalculator.detectAddressType(params.userAddress);
    const platformFeeAddressType = this.sizeCalculator.detectAddressType(params.platformFeeAddress);
    
    // 2. Calculer taille OP_RETURN (pas de limite avec v30)
    const opReturnSize = this.sizeCalculator.estimateOpReturnSize(params.message);
    
    // 3. Estimer vsize avec TxWeightEstimator
    // On estime d'abord avec un input pour calculer la taille
    const estimatedInputCount = Math.ceil((params.feeRate * 200 + PLATFORM_CONFIG.FEE_AMOUNT + PLATFORM_CONFIG.DUST_THRESHOLD) / 100000);
    const estimatedInputCountFinal = Math.max(1, estimatedInputCount);
    
    const vsize = this.sizeCalculator.estimateTransactionVSize(
      estimatedInputCountFinal,
      userAddressType,
      3, // OP_RETURN + Change + Fees
      [userAddressType, platformFeeAddressType],
      opReturnSize
    );
    
    // 4. Calculer frais estimés
    // Gérer les feeRate décimaux en calculant manuellement: vsize * feeRate
    // vsize.value est un bigint, feeRate peut être décimal (ex: 6.501)
    const estimatedFee = Number(vsize.value) * params.feeRate;
    const estimatedFeeBigInt = BigInt(Math.round(estimatedFee));
    
    // 5. Sélectionner UTXOs
    const requiredAmount = estimatedFeeBigInt + BigInt(PLATFORM_CONFIG.FEE_AMOUNT) + BigInt(PLATFORM_CONFIG.DUST_THRESHOLD);
    const selectedUTXOs = this.selectUTXOs(params.utxos, requiredAmount);
    
    if (selectedUTXOs.length === 0) {
      throw new Error('Insufficient UTXOs to cover transaction costs');
    }
    
    // 6. Recalculer avec le nombre réel d'inputs
    const totalInput = selectedUTXOs.reduce((sum, utxo) => sum + BigInt(utxo.value), 0n);
    const finalVSize = this.sizeCalculator.estimateTransactionVSize(
      selectedUTXOs.length,
      userAddressType,
      3,
      [userAddressType, platformFeeAddressType],
      opReturnSize
    );
    // Gérer les feeRate décimaux pour le calcul final
    const finalFee = Number(finalVSize.value) * params.feeRate;
    const finalFeeBigInt = BigInt(Math.round(finalFee));
    
    // 7. Calculer change
    const change = this.calculateChange(totalInput, BigInt(PLATFORM_CONFIG.FEE_AMOUNT), finalFeeBigInt);
    
    if (change < 0n) {
      throw new Error(`Insufficient funds. Need ${Math.abs(Number(change))} more satoshis for fee.`);
    }
    
    // 8. Construire PSBT avec bitcoinjs-lib
    const psbt = new bitcoin.Psbt({ network });
    
    // Ajouter inputs
    // IMPORTANT: Pour Taproot, utiliser le scriptPubKey directement depuis les UTXOs
    // car le wallet a besoin du scriptPubKey exact de la blockchain pour signer
    console.log('[OpReturnPsbtBuilder] Adding inputs:', {
      utxosCount: selectedUTXOs.length,
      firstUtxoScriptPubKey: selectedUTXOs[0]?.scriptPubKey
    });
    
    for (const utxo of selectedUTXOs) {
      try {
        // Utiliser le scriptPubKey depuis l'UTXO si disponible, sinon le dériver
        let scriptPubKey: Buffer;
        if (utxo.scriptPubKey && utxo.scriptPubKey.length > 0) {
          // Utiliser le scriptPubKey directement depuis l'UTXO (format hex)
          scriptPubKey = Buffer.from(utxo.scriptPubKey, 'hex');
          console.log('[OpReturnPsbtBuilder] Using scriptPubKey from UTXO:', {
            txid: utxo.txid,
            vout: utxo.vout,
            scriptPubKeyHex: utxo.scriptPubKey,
            scriptPubKeyLength: scriptPubKey.length
          });
        } else {
          // Fallback: dériver depuis la publicKey (pour compatibilité)
          console.warn('[OpReturnPsbtBuilder] No scriptPubKey in UTXO, deriving from publicKey');
          const derivedScriptPubKey = await this.getScriptPubKeyFromPublicKey();
          scriptPubKey = Buffer.from(derivedScriptPubKey);
        }
        
        // Pour Taproot, extraire tapInternalKey depuis le scriptPubKey
        // Format Taproot: OP_1 (0x51) + 0x20 + 32-byte x-only pubkey = 34 bytes = 68 chars hex
        // tapInternalKey = les 32 bytes après "5120" (64 chars hex)
        let tapInternalKey: Buffer | undefined;
        if (userAddressType === 'v1_p2tr' && utxo.scriptPubKey) {
          // Vérifier le format Taproot: doit commencer par "5120" et faire 68 chars (34 bytes)
          if (utxo.scriptPubKey.startsWith('5120') && utxo.scriptPubKey.length === 68) {
            // Extraire tapInternalKey: les 64 chars après "5120"
            const tapInternalKeyHex = utxo.scriptPubKey.substring(4); // 4 chars = "5120"
            tapInternalKey = Buffer.from(tapInternalKeyHex, 'hex');
            console.log('[OpReturnPsbtBuilder] Extracted tapInternalKey for Taproot input:', {
              txid: utxo.txid,
              vout: utxo.vout,
              tapInternalKeyHex: tapInternalKeyHex.substring(0, 16) + '...',
              tapInternalKeyLength: tapInternalKey.length
            });
          } else {
            console.warn('[OpReturnPsbtBuilder] Taproot address but scriptPubKey format unexpected:', {
              scriptPubKeyLength: utxo.scriptPubKey.length,
              startsWith5120: utxo.scriptPubKey.startsWith('5120')
            });
          }
        }
        
        // Construire l'objet input
        const inputData: any = {
          hash: utxo.txid,
          index: utxo.vout,
          witnessUtxo: {
            value: Number(utxo.value),
            script: scriptPubKey
          }
        };
        
        // Ajouter tapInternalKey pour Taproot (requis par BIP-371 et certains wallets comme Xverse)
        if (tapInternalKey) {
          inputData.tapInternalKey = tapInternalKey;
          
          // Pour Taproot, ajouter sighashType par défaut (SIGHASH_ALL = 0x01)
          // Cela aide certains wallets comme Phantom à comprendre comment signer
          inputData.sighashType = 0x01; // SIGHASH_ALL
          
          // Pour Phantom, essayer d'obtenir le masterFingerprint directement depuis l'API Phantom
          // Phantom nécessite tapBip32Derivation avec le vrai masterFingerprint
          const phantom = (window as any).phantom?.bitcoin;
          if (phantom) {
            try {
              let masterFingerprint: any = null;
              
              // Essayer getMasterFingerprint() direct
              if (typeof phantom.getMasterFingerprint === 'function') {
                try {
                  masterFingerprint = await phantom.getMasterFingerprint();
                } catch (e: any) {
                  // Ignorer silencieusement
                }
              }
              
              // Essayer request() avec method
              if (!masterFingerprint && typeof phantom.request === 'function') {
                try {
                  masterFingerprint = await phantom.request({ method: 'getMasterFingerprint' });
                } catch (e: any) {
                  // Ignorer silencieusement
                }
              }
              
              if (masterFingerprint) {
                // Convertir en Buffer
                let fingerprintBuffer: Buffer;
                if (typeof masterFingerprint === 'string') {
                  fingerprintBuffer = Buffer.from(masterFingerprint, 'hex');
                } else if (Buffer.isBuffer(masterFingerprint)) {
                  fingerprintBuffer = masterFingerprint;
                } else if (Array.isArray(masterFingerprint)) {
                  fingerprintBuffer = Buffer.from(masterFingerprint);
                } else {
                  fingerprintBuffer = Buffer.from(String(masterFingerprint), 'hex');
                }
                
                if (fingerprintBuffer.length === 4) {
                  inputData.tapBip32Derivation = [{
                    masterFingerprint: fingerprintBuffer,
                    pubkey: tapInternalKey,
                    path: "m/86'/0'/0'/0/0",
                    leafHashes: []
                  }];
                }
              }
            } catch (error: any) {
              // Ignorer silencieusement - le problème sera détecté dans lasereyes.service.ts
            }
          }
        }
        
        psbt.addInput(inputData);
        console.log('[OpReturnPsbtBuilder] Input added:', { 
          txid: utxo.txid, 
          vout: utxo.vout, 
          value: utxo.value,
          hasTapInternalKey: !!tapInternalKey,
          addressType: userAddressType
        });
      } catch (error: any) {
        console.error('[OpReturnPsbtBuilder] Error adding input:', error);
        throw new Error(`Failed to add input ${utxo.txid}:${utxo.vout}: ${error.message}`);
      }
    }
    
    console.log('[OpReturnPsbtBuilder] All inputs added. Input count:', psbt.inputCount);
    
    // OUTPUT 0: OP_RETURN avec message (CRITIQUE: doit être en premier)
    const opReturnScript = this.createOpReturnScript(params.message);
    console.log('[OpReturnPsbtBuilder] Adding OP_RETURN output:', {
      scriptType: opReturnScript.constructor.name,
      isUint8Array: opReturnScript instanceof Uint8Array,
      isBuffer: Buffer.isBuffer(opReturnScript),
      scriptLength: opReturnScript.length,
      messageLength: params.message.length,
      value: 0n,
      valueType: typeof 0n,
      psbtInputsCount: psbt.inputCount
    });
    try {
      psbt.addOutput({
        script: Buffer.from(opReturnScript), // Convert Uint8Array to Buffer
        value: 0 // number
      });
      console.log('[OpReturnPsbtBuilder] OP_RETURN output added successfully');
    } catch (error: any) {
      console.error('[OpReturnPsbtBuilder] Error adding OP_RETURN output:', error);
      console.error('[OpReturnPsbtBuilder] Error details:', {
        message: error.message,
        stack: error.stack,
        psbtInputsCount: psbt.inputCount,
        psbtOutputsCount: psbt.txOutputs.length
      });
      throw error;
    }
    
    // OUTPUT 1: Change (CRITIQUE: doit être en deuxième)
    if (change >= BigInt(PLATFORM_CONFIG.DUST_THRESHOLD)) {
      console.log('[OpReturnPsbtBuilder] Adding Change output (OP_RETURN):', {
        address: params.userAddress,
        changeValue: change.toString(),
        changeType: typeof change,
        changeAsNumber: Number(change),
        changeAsBigInt: BigInt(Number(change)),
        dustThreshold: PLATFORM_CONFIG.DUST_THRESHOLD,
        psbtOutputsCount: psbt.txOutputs.length
      });
      try {
        psbt.addOutput({
          address: params.userAddress,
          value: Number(change) // Convert to number
        });
        console.log('[OpReturnPsbtBuilder] Change output (OP_RETURN) added successfully');
      } catch (error: any) {
        console.error('[OpReturnPsbtBuilder] Error adding Change output (OP_RETURN):', error);
        console.error('[OpReturnPsbtBuilder] Error details:', {
          message: error.message,
          stack: error.stack,
          address: params.userAddress,
          changeValue: change.toString(),
          psbtInputsCount: psbt.inputCount,
          psbtOutputsCount: psbt.txOutputs.length
        });
        throw error;
      }
    } else {
      console.log('[OpReturnPsbtBuilder] Skipping Change output (OP_RETURN) (below dust threshold):', {
        change: change.toString(),
        dustThreshold: PLATFORM_CONFIG.DUST_THRESHOLD
      });
    }
    
    // OUTPUT 2: Platform fees (CRITIQUE: doit être en troisième)
    console.log('[OpReturnPsbtBuilder] Adding Platform fees output (OP_RETURN):', {
      address: params.platformFeeAddress,
      feeAmount: PLATFORM_CONFIG.FEE_AMOUNT,
      feeAmountType: typeof PLATFORM_CONFIG.FEE_AMOUNT,
      feeAmountAsBigInt: BigInt(PLATFORM_CONFIG.FEE_AMOUNT),
      psbtOutputsCount: psbt.txOutputs.length
    });
    try {
      psbt.addOutput({
        address: params.platformFeeAddress,
        value: PLATFORM_CONFIG.FEE_AMOUNT // number
      });
      console.log('[OpReturnPsbtBuilder] Platform fees output (OP_RETURN) added successfully');
    } catch (error: any) {
      console.error('[OpReturnPsbtBuilder] Error adding Platform fees output (OP_RETURN):', error);
      console.error('[OpReturnPsbtBuilder] Error details:', {
        message: error.message,
        stack: error.stack,
        address: params.platformFeeAddress,
        feeAmount: PLATFORM_CONFIG.FEE_AMOUNT,
        psbtInputsCount: psbt.inputCount,
        psbtOutputsCount: psbt.txOutputs.length
      });
      throw error;
    }
    
    // 9. Retourner PSBT en hex (format requis par LaserEyes)
    const psbtHex = psbt.toHex();
    return {
      psbtHex: psbtHex,
      fee: finalFee,
      estimatedSize: Number(finalVSize.value),
      addressType: userAddressType,
      inputs: selectedUTXOs.map(utxo => ({
        txid: utxo.txid,
        vout: utxo.vout,
        value: utxo.value,
        address: utxo.address,
        scriptPubKey: utxo.scriptPubKey
      })),
      outputs: [
        { type: 'OP_RETURN', value: 0 },
        ...(change >= BigInt(PLATFORM_CONFIG.DUST_THRESHOLD) 
          ? [{ type: 'change' as const, address: params.userAddress, value: Number(change) }]
          : []),
        { type: 'fees' as const, address: params.platformFeeAddress, value: PLATFORM_CONFIG.FEE_AMOUNT }
      ]
    };
  }

  /**
   * Construit un PSBT pour mint STONES (OP_RETURN avec OP_PUSHNUM_13 uniquement)
   * @param params Paramètres de construction
   * @returns PSBT en format hex
   */
  async buildStonesPSBT(params: BuildStonesPSBTParams): Promise<PSBTResult> {
    // Initialiser ECC dès le début (requis pour Taproot dans inputs ET outputs)
    await initializeEcc();
    
    const network = this.getNetwork();
    
    // 1. Détecter type d'adresse utilisateur
    const userAddressType = this.sizeCalculator.detectAddressType(params.userAddress);
    const platformFeeAddressType = this.sizeCalculator.detectAddressType(params.platformFeeAddress);
    
    // 2. Calculer taille STONES (OP_RETURN + OP_PUSHNUM_13 = 2 bytes)
    const stonesSize = this.sizeCalculator.estimateStonesSize();
    
    // 3. Estimer vsize
    const estimatedInputCount = Math.ceil((params.feeRate * 200 + PLATFORM_CONFIG.FEE_AMOUNT + PLATFORM_CONFIG.DUST_THRESHOLD) / 100000);
    const estimatedInputCountFinal = Math.max(1, estimatedInputCount);
    
    const vsize = this.sizeCalculator.estimateTransactionVSize(
      estimatedInputCountFinal,
      userAddressType,
      3,
      [userAddressType, platformFeeAddressType],
      stonesSize
    );
    
    // 4. Calculer frais estimés
    // Gérer les feeRate décimaux en calculant manuellement: vsize * feeRate
    // vsize.value est un bigint, feeRate peut être décimal (ex: 6.501)
    const estimatedFee = Number(vsize.value) * params.feeRate;
    const estimatedFeeBigInt = BigInt(Math.round(estimatedFee));
    
    // 5. Sélectionner UTXOs
    const requiredAmount = estimatedFeeBigInt + BigInt(PLATFORM_CONFIG.FEE_AMOUNT) + BigInt(PLATFORM_CONFIG.DUST_THRESHOLD);
    const selectedUTXOs = this.selectUTXOs(params.utxos, requiredAmount);
    
    if (selectedUTXOs.length === 0) {
      throw new Error('Insufficient UTXOs to cover transaction costs');
    }
    
    // 6. Recalculer avec le nombre réel d'inputs
    const totalInput = selectedUTXOs.reduce((sum, utxo) => sum + BigInt(utxo.value), 0n);
    const finalVSize = this.sizeCalculator.estimateTransactionVSize(
      selectedUTXOs.length,
      userAddressType,
      3,
      [userAddressType, platformFeeAddressType],
      stonesSize
    );
    // Gérer les feeRate décimaux pour le calcul final
    const finalFee = Number(finalVSize.value) * params.feeRate;
    const finalFeeBigInt = BigInt(Math.round(finalFee));
    
    // 7. Calculer change
    const change = this.calculateChange(totalInput, BigInt(PLATFORM_CONFIG.FEE_AMOUNT), finalFeeBigInt);
    
    if (change < 0n) {
      throw new Error(`Insufficient funds. Need ${Math.abs(Number(change))} more satoshis for fee.`);
    }
    
    // 8. Construire PSBT avec bitcoinjs-lib
    const psbt = new bitcoin.Psbt({ network });
    
    // Ajouter inputs
    // IMPORTANT: Pour Taproot, utiliser le scriptPubKey directement depuis les UTXOs
    // car le wallet a besoin du scriptPubKey exact de la blockchain pour signer
    console.log('[OpReturnPsbtBuilder] Adding inputs:', {
      utxosCount: selectedUTXOs.length,
      firstUtxoScriptPubKey: selectedUTXOs[0]?.scriptPubKey
    });
    
    for (const utxo of selectedUTXOs) {
      try {
        // Utiliser le scriptPubKey depuis l'UTXO si disponible, sinon le dériver
        let scriptPubKey: Buffer;
        if (utxo.scriptPubKey && utxo.scriptPubKey.length > 0) {
          // Utiliser le scriptPubKey directement depuis l'UTXO (format hex)
          scriptPubKey = Buffer.from(utxo.scriptPubKey, 'hex');
          console.log('[OpReturnPsbtBuilder] Using scriptPubKey from UTXO:', {
            txid: utxo.txid,
            vout: utxo.vout,
            scriptPubKeyHex: utxo.scriptPubKey,
            scriptPubKeyLength: scriptPubKey.length
          });
        } else {
          // Fallback: dériver depuis la publicKey (pour compatibilité)
          console.warn('[OpReturnPsbtBuilder] No scriptPubKey in UTXO, deriving from publicKey');
          const derivedScriptPubKey = await this.getScriptPubKeyFromPublicKey();
          scriptPubKey = Buffer.from(derivedScriptPubKey);
        }
        
        // Pour Taproot, extraire tapInternalKey depuis le scriptPubKey
        // Format Taproot: OP_1 (0x51) + 0x20 + 32-byte x-only pubkey = 34 bytes = 68 chars hex
        // tapInternalKey = les 32 bytes après "5120" (64 chars hex)
        let tapInternalKey: Buffer | undefined;
        if (userAddressType === 'v1_p2tr' && utxo.scriptPubKey) {
          // Vérifier le format Taproot: doit commencer par "5120" et faire 68 chars (34 bytes)
          if (utxo.scriptPubKey.startsWith('5120') && utxo.scriptPubKey.length === 68) {
            // Extraire tapInternalKey: les 64 chars après "5120"
            const tapInternalKeyHex = utxo.scriptPubKey.substring(4); // 4 chars = "5120"
            tapInternalKey = Buffer.from(tapInternalKeyHex, 'hex');
            console.log('[OpReturnPsbtBuilder] Extracted tapInternalKey for Taproot input:', {
              txid: utxo.txid,
              vout: utxo.vout,
              tapInternalKeyHex: tapInternalKeyHex.substring(0, 16) + '...',
              tapInternalKeyLength: tapInternalKey.length
            });
          } else {
            console.warn('[OpReturnPsbtBuilder] Taproot address but scriptPubKey format unexpected:', {
              scriptPubKeyLength: utxo.scriptPubKey.length,
              startsWith5120: utxo.scriptPubKey.startsWith('5120')
            });
          }
        }
        
        // Construire l'objet input
        const inputData: any = {
          hash: utxo.txid,
          index: utxo.vout,
          witnessUtxo: {
            value: Number(utxo.value),
            script: scriptPubKey
          }
        };
        
        // Ajouter tapInternalKey pour Taproot (requis par BIP-371 et certains wallets comme Xverse)
        if (tapInternalKey) {
          inputData.tapInternalKey = tapInternalKey;
          
          // Pour Taproot, ajouter sighashType par défaut (SIGHASH_ALL = 0x01)
          // Cela aide certains wallets comme Phantom à comprendre comment signer
          inputData.sighashType = 0x01; // SIGHASH_ALL
          
          // Pour Phantom, essayer d'obtenir le masterFingerprint directement depuis l'API Phantom
          // Phantom nécessite tapBip32Derivation avec le vrai masterFingerprint
          const phantom = (window as any).phantom?.bitcoin;
          if (phantom) {
            try {
              let masterFingerprint: any = null;
              
              // Essayer getMasterFingerprint() direct
              if (typeof phantom.getMasterFingerprint === 'function') {
                try {
                  masterFingerprint = await phantom.getMasterFingerprint();
                } catch (e: any) {
                  // Ignorer silencieusement
                }
              }
              
              // Essayer request() avec method
              if (!masterFingerprint && typeof phantom.request === 'function') {
                try {
                  masterFingerprint = await phantom.request({ method: 'getMasterFingerprint' });
                } catch (e: any) {
                  // Ignorer silencieusement
                }
              }
              
              if (masterFingerprint) {
                // Convertir en Buffer
                let fingerprintBuffer: Buffer;
                if (typeof masterFingerprint === 'string') {
                  fingerprintBuffer = Buffer.from(masterFingerprint, 'hex');
                } else if (Buffer.isBuffer(masterFingerprint)) {
                  fingerprintBuffer = masterFingerprint;
                } else if (Array.isArray(masterFingerprint)) {
                  fingerprintBuffer = Buffer.from(masterFingerprint);
                } else {
                  fingerprintBuffer = Buffer.from(String(masterFingerprint), 'hex');
                }
                
                if (fingerprintBuffer.length === 4) {
                  inputData.tapBip32Derivation = [{
                    masterFingerprint: fingerprintBuffer,
                    pubkey: tapInternalKey,
                    path: "m/86'/0'/0'/0/0",
                    leafHashes: []
                  }];
                }
              }
            } catch (error: any) {
              // Ignorer silencieusement - le problème sera détecté dans lasereyes.service.ts
            }
          }
        }
        
        psbt.addInput(inputData);
        console.log('[OpReturnPsbtBuilder] Input added:', { 
          txid: utxo.txid, 
          vout: utxo.vout, 
          value: utxo.value,
          hasTapInternalKey: !!tapInternalKey,
          addressType: userAddressType
        });
      } catch (error: any) {
        console.error('[OpReturnPsbtBuilder] Error adding input:', error);
        throw new Error(`Failed to add input ${utxo.txid}:${utxo.vout}: ${error.message}`);
      }
    }
    
    console.log('[OpReturnPsbtBuilder] All inputs added. Input count:', psbt.inputCount);
    
    // OUTPUT 0: OP_RETURN avec OP_PUSHNUM_13 (CRITIQUE: doit être en premier)
    const stonesScript = this.createStonesScript();
    console.log('[OpReturnPsbtBuilder] Adding STONES output:', {
      scriptType: stonesScript.constructor.name,
      isUint8Array: stonesScript instanceof Uint8Array,
      isBuffer: Buffer.isBuffer(stonesScript),
      scriptLength: stonesScript.length,
      scriptBytes: Array.from(stonesScript),
      value: 0n,
      valueType: typeof 0n
    });
    try {
      psbt.addOutput({
        script: Buffer.from(stonesScript), // Convert Uint8Array to Buffer
        value: 0 // number
      });
      console.log('[OpReturnPsbtBuilder] STONES output added successfully');
    } catch (error: any) {
      console.error('[OpReturnPsbtBuilder] Error adding STONES output:', error);
      console.error('[OpReturnPsbtBuilder] Error details:', {
        message: error.message,
        stack: error.stack,
        psbtInputsCount: psbt.inputCount,
        psbtOutputsCount: psbt.txOutputs.length
      });
      throw error;
    }
    
    // OUTPUT 1: Change (CRITIQUE: doit être en deuxième)
    if (change >= BigInt(PLATFORM_CONFIG.DUST_THRESHOLD)) {
      console.log('[OpReturnPsbtBuilder] Adding Change output (STONES):', {
        address: params.userAddress,
        changeValue: change.toString(),
        changeType: typeof change,
        changeAsNumber: Number(change),
        changeAsBigInt: BigInt(Number(change)),
        dustThreshold: PLATFORM_CONFIG.DUST_THRESHOLD,
        psbtOutputsCount: psbt.txOutputs.length
      });
      try {
        psbt.addOutput({
          address: params.userAddress,
          value: Number(change) // Convert to number
        });
        console.log('[OpReturnPsbtBuilder] Change output (STONES) added successfully');
      } catch (error: any) {
        console.error('[OpReturnPsbtBuilder] Error adding Change output (STONES):', error);
        console.error('[OpReturnPsbtBuilder] Error details:', {
          message: error.message,
          stack: error.stack,
          address: params.userAddress,
          changeValue: change.toString(),
          psbtInputsCount: psbt.inputCount,
          psbtOutputsCount: psbt.txOutputs.length
        });
        throw error;
      }
    } else {
      console.log('[OpReturnPsbtBuilder] Skipping Change output (STONES) (below dust threshold):', {
        change: change.toString(),
        dustThreshold: PLATFORM_CONFIG.DUST_THRESHOLD
      });
    }
    
    // OUTPUT 2: Platform fees (CRITIQUE: doit être en troisième)
    console.log('[OpReturnPsbtBuilder] Adding Platform fees output (STONES):', {
      address: params.platformFeeAddress,
      feeAmount: PLATFORM_CONFIG.FEE_AMOUNT,
      feeAmountType: typeof PLATFORM_CONFIG.FEE_AMOUNT,
      feeAmountAsBigInt: BigInt(PLATFORM_CONFIG.FEE_AMOUNT),
      psbtOutputsCount: psbt.txOutputs.length
    });
    try {
      psbt.addOutput({
        address: params.platformFeeAddress,
        value: PLATFORM_CONFIG.FEE_AMOUNT // number
      });
      console.log('[OpReturnPsbtBuilder] Platform fees output (STONES) added successfully');
    } catch (error: any) {
      console.error('[OpReturnPsbtBuilder] Error adding Platform fees output (STONES):', error);
      console.error('[OpReturnPsbtBuilder] Error details:', {
        message: error.message,
        stack: error.stack,
        address: params.platformFeeAddress,
        feeAmount: PLATFORM_CONFIG.FEE_AMOUNT,
        psbtInputsCount: psbt.inputCount,
        psbtOutputsCount: psbt.txOutputs.length
      });
      throw error;
    }
    
    // 9. Retourner PSBT en hex
    return {
      psbtHex: psbt.toHex(),
      fee: finalFee,
      estimatedSize: Number(finalVSize.value),
      addressType: userAddressType,
      inputs: selectedUTXOs.map(utxo => ({
        txid: utxo.txid,
        vout: utxo.vout,
        value: utxo.value,
        address: utxo.address,
        scriptPubKey: utxo.scriptPubKey
      })),
      outputs: [
        { type: 'OP_RETURN', value: 0 },
        ...(change >= BigInt(PLATFORM_CONFIG.DUST_THRESHOLD) 
          ? [{ type: 'change' as const, address: params.userAddress, value: Number(change) }]
          : []),
        { type: 'fees' as const, address: params.platformFeeAddress, value: PLATFORM_CONFIG.FEE_AMOUNT }
      ]
    };
  }

  /**
   * Crée un script OP_RETURN avec le message utilisateur
   * Bitcoin v30 supporte jusqu'à 4 Mo, pas de limite
   * @param message Message à encoder
   * @returns Script OP_RETURN en Uint8Array
   */
  private createOpReturnScript(message: string): Uint8Array {
    const messageBuffer = Buffer.from(message, 'utf8');
    // bitcoin.script.compile() retourne un Uint8Array directement
    const compiled = bitcoin.script.compile([
      bitcoin.opcodes.OP_RETURN,
      messageBuffer as any // Cast nécessaire pour TypeScript
    ]);
    // Retourner directement le Uint8Array (pas besoin de conversion)
    return compiled;
  }

  /**
   * Crée un script STONES (OP_RETURN + OP_PUSHNUM_13 uniquement)
   * @returns Script STONES en Uint8Array
   */
  private createStonesScript(): Uint8Array {
    // OP_13 = OP_PUSHNUM_13 = 0x5d (93 decimal)
    // bitcoinjs-lib expose OP_13 directement
    const compiled = bitcoin.script.compile([
      bitcoin.opcodes.OP_RETURN,
      bitcoin.opcodes.OP_13 // OP_PUSHNUM_13
    ]);
    // Retourner directement le Uint8Array (pas besoin de conversion)
    return compiled;
  }

  /**
   * Sélectionne les UTXOs nécessaires pour couvrir le montant requis
   * Algorithme simple: sélectionner jusqu'à couvrir le montant
   * @param utxos Liste des UTXOs disponibles
   * @param requiredAmount Montant requis en satoshis
   * @returns UTXOs sélectionnés
   */
  private selectUTXOs(utxos: UTXO[], requiredAmount: bigint): UTXO[] {
    const sorted = [...utxos].sort((a, b) => b.value - a.value); // Trier par valeur décroissante
    const selected: UTXO[] = [];
    let total = 0n;
    
    for (const utxo of sorted) {
      selected.push(utxo);
      total += BigInt(utxo.value);
      if (total >= requiredAmount) {
        break;
      }
    }
    
    if (total < requiredAmount) {
      return []; // Pas assez de fonds
    }
    
    return selected;
  }

  /**
   * Calcule le change à retourner à l'utilisateur
   * @param totalInput Total des inputs en satoshis
   * @param platformFee Fees plateforme en satoshis
   * @param fee Frais de transaction en satoshis
   * @returns Change en satoshis
   */
  private calculateChange(totalInput: bigint, platformFee: bigint, fee: bigint): bigint {
    return totalInput - platformFee - fee;
  }

  /**
   * Obtient le réseau Bitcoin selon StateService
   * @returns Réseau bitcoinjs-lib
   */
  private getNetwork(): bitcoin.Network {
    const network = this.stateService.network;
    
    if (!network || network === '' || network === 'mainnet') {
      return networks.bitcoin;
    }
    
    if (network === 'testnet' || network === 'testnet4' || network === 'signet') {
      return networks.testnet;
    }
    
    // Par défaut mainnet
    return networks.bitcoin;
  }
}

