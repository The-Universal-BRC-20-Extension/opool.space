import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { LaserEyesService } from '@app/services/lasereyes.service';
import { OpReturnPsbtBuilderService, PSBTResult, UTXO } from '@app/services/op-return-psbt-builder.service';
import { PsbtValidatorService } from '@app/services/psbt-validator.service';
import { TransactionApiService } from '@app/services/transaction-api.service';
import { ApiService } from '@app/services/api.service';
import { PsbtSizeCalculatorService } from '@app/services/psbt-size-calculator.service';
import { ElectrsApiService } from '@app/services/electrs-api.service';
import { PLATFORM_CONFIG } from '@app/config/platform.config';
import { AddressType } from '@app/shared/address-utils';
// Import LaserEyes wallet providers
// Note: These will be imported dynamically when needed

/**
 * Composant pour mint des messages OP_RETURN et STONES
 */
@Component({
    selector: 'app-op-return-mint',
    templateUrl: './op-return-mint.component.html',
    styleUrls: ['./op-return-mint.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class OpReturnMintComponent implements OnInit {
  // Mode de mint
  mode: 'message' | 'stones' = 'message';
  
  // Message utilisateur (pas de limite avec v30)
  message: string = '';
  
  // État wallet
  isConnected: boolean = false;
  walletAddress: string = '';
  walletAddressType: AddressType | null = null;
  selectedWallet: string | null = null;
  showWalletSelector: boolean = false;
  
  // Liste complète de tous les wallets supportés par LaserEyes
  // Documentation: https://www.lasereyes.build/docs/wallets
  private allWallets = [
    { id: 'unisat', name: 'UniSat', icon: 'wallet' as const, providerId: 'unisat' },
    { id: 'xverse', name: 'Xverse', icon: 'wallet' as const, providerId: 'xverse' },
    { id: 'leather', name: 'Leather', icon: 'wallet' as const, providerId: 'leather' },
    { id: 'okx', name: 'OKX', icon: 'wallet' as const, providerId: 'okx' },
    { id: 'phantom', name: 'Phantom', icon: 'wallet' as const, providerId: 'phantom' },
    { id: 'oyl', name: 'OYL', icon: 'wallet' as const, providerId: 'oyl' },
    { id: 'magic-eden', name: 'Magic Eden', icon: 'wallet' as const, providerId: 'magic_eden' },
    { id: 'wizz', name: 'Wizz', icon: 'wallet' as const, providerId: 'wizz' },
    { id: 'orange', name: 'Orange', icon: 'wallet' as const, providerId: 'orange' },
    { id: 'op_net', name: 'OP Net', icon: 'wallet' as const, providerId: 'op_net' },
  ];

  // Wallets disponibles (filtrés selon ceux détectés)
  availableWallets: { id: string; name: string; icon: 'wallet' }[] = [];

  /**
   * Récupère le nom du wallet connecté
   */
  getWalletName(): string {
    if (!this.selectedWallet) return '';
    const wallet = this.availableWallets.find(w => w.id === this.selectedWallet);
    return wallet?.name || this.selectedWallet;
  }
  
  // États UI
  isLoading: boolean = false;
  error: string | null = null;
  success: boolean = false;
  txid: string | null = null;
  txUrl: string | null = null;
  
  // Preview transaction
  psbtPreview: PSBTResult | null = null;
  estimatedFee: number = 0;
  estimatedSize: number = 0;
  inputCount: number = 0;
  
  // UTXOs
  utxos: UTXO[] = [];
  
  // Fee rate
  feeRate: number = PLATFORM_CONFIG.DEFAULT_FEE_RATE;

  constructor(
    private laserEyesService: LaserEyesService,
    private psbtBuilder: OpReturnPsbtBuilderService,
    private psbtValidator: PsbtValidatorService,
    private transactionApi: TransactionApiService,
    private apiService: ApiService,
    private sizeCalculator: PsbtSizeCalculatorService,
    private electrsApi: ElectrsApiService,
    private cd: ChangeDetectorRef
  ) {}

  async ngOnInit(): Promise<void> {
    // Initialiser LaserEyes si pas déjà fait
    if (!this.laserEyesService.isInitialized()) {
      try {
        await this.laserEyesService.initialize();
        console.log('[OpReturnMint] LaserEyes initialized');
      } catch (error) {
        console.error('[OpReturnMint] Failed to initialize LaserEyes:', error);
      }
    }

    // Filtrer les wallets pour n'afficher que ceux détectés
    // Attendre un peu pour que LaserEyes détecte les wallets
    setTimeout(() => {
      this.updateAvailableWallets();
    }, 500);
  }

  /**
   * Affiche le sélecteur de wallet
   */
  showWalletSelection(): void {
    this.showWalletSelector = true;
    this.error = null;
    this.cd.markForCheck();
  }

  /**
   * Connecte le wallet sélectionné via LaserEyes
   */
  async connectWallet(walletId?: string): Promise<void> {
    try {
      this.isLoading = true;
      this.error = null;
      this.showWalletSelector = false;
      this.cd.markForCheck();

      // Si aucun wallet n'est spécifié, afficher le sélecteur
      if (!walletId) {
        this.showWalletSelector = true;
        this.isLoading = false;
        this.cd.markForCheck();
        return;
      }

      // Vérifier que LaserEyes est initialisé
      if (!this.laserEyesService.isInitialized()) {
        await this.laserEyesService.initialize();
      }

      // Connecter le wallet sélectionné
      this.walletAddress = await this.laserEyesService.connectWallet(walletId);
      this.selectedWallet = walletId;
      
      // Vérifier la connexion
      if (!this.walletAddress) {
        throw new Error('Failed to get wallet address after connection');
      }

      // Détecter le type d'adresse
      this.walletAddressType = this.sizeCalculator.detectAddressType(this.walletAddress);
      this.isConnected = true;
      
      // Récupérer UTXOs
      await this.loadUTXOs();
      
      // Mettre à jour preview automatiquement
      await this.updatePreview();
    } catch (error: any) {
      this.error = error.message || 'Failed to connect wallet';
      console.error('[OpReturnMint] Wallet connection error:', error);
      this.isConnected = false;
      this.walletAddress = '';
      this.selectedWallet = null;
    } finally {
      this.isLoading = false;
      this.cd.markForCheck();
    }
  }

  /**
   * Met à jour la liste des wallets disponibles en fonction de ceux détectés
   */
  updateAvailableWallets(): void {
    if (!this.laserEyesService.isInitialized()) {
      // Si LaserEyes n'est pas initialisé, afficher tous les wallets
      this.availableWallets = this.allWallets.map(w => ({ id: w.id, name: w.name, icon: w.icon }));
      return;
    }

    // Filtrer pour ne garder que les wallets détectés
    this.availableWallets = this.allWallets
      .filter(wallet => this.laserEyesService.isWalletDetected(wallet.providerId))
      .map(w => ({ id: w.id, name: w.name, icon: w.icon }));

    console.log('[OpReturnMint] Detected wallets:', this.availableWallets.length, 'out of', this.allWallets.length);
    this.cd.markForCheck();
  }

  /**
   * Déconnecte le wallet
   */
  async disconnectWallet(): Promise<void> {
    try {
      const client = this.laserEyesService.getClient();
      client.disconnect();
      this.isConnected = false;
      this.walletAddress = '';
      this.walletAddressType = null;
      this.selectedWallet = null;
      this.utxos = [];
      this.psbtPreview = null;
      this.showWalletSelector = false;
      this.cd.markForCheck();
    } catch (error) {
      console.error('[OpReturnMint] Disconnect error:', error);
    }
  }

  /**
   * Charge les UTXOs du wallet via LaserEyes
   * Documentation: https://www.lasereyes.build/docs/laser-eyes-client
   */
  private async loadUTXOs(): Promise<void> {
    if (!this.walletAddress) {
      console.warn('[OpReturnMint] Cannot load UTXOs: no wallet address');
      this.utxos = [];
      return;
    }

    try {
      console.log('[OpReturnMint] Loading UTXOs via LaserEyes for address:', this.walletAddress);
      
      // Utiliser LaserEyes pour obtenir les UTXOs (méthode native)
      const utxos = await this.laserEyesService.getUtxos();
      console.log('[OpReturnMint] UTXOs from LaserEyes:', utxos);
      
      if (!utxos || utxos.length === 0) {
        console.warn('[OpReturnMint] No UTXOs found via LaserEyes, trying API fallback...');
        
        // Fallback: utiliser l'API backend si LaserEyes ne retourne rien
        try {
          const apiUtxos = await this.electrsApi.getAddressUtxos$(this.walletAddress).toPromise();
          if (apiUtxos && apiUtxos.length > 0) {
            console.log('[OpReturnMint] Using UTXOs from API fallback:', apiUtxos);
            this.utxos = apiUtxos.map((utxo: any) => ({
              txid: utxo.txid,
              vout: utxo.vout || utxo.index || 0,
              value: Number(utxo.value || 0),
              address: this.walletAddress,
              scriptPubKey: utxo.scriptpubkey || utxo.scriptPubKey || ''
            }));
            this.error = null;
            this.cd.markForCheck();
            return;
          }
        } catch (apiError) {
          console.error('[OpReturnMint] API fallback also failed:', apiError);
        }
        
        this.utxos = [];
        this.error = 'No UTXOs found. Please ensure your wallet has funds.';
        this.cd.markForCheck();
        return;
      }
      
      // Utiliser les UTXOs de LaserEyes
      this.utxos = utxos;
      console.log('[OpReturnMint] UTXOs loaded successfully:', this.utxos.length);
      this.error = null; // Clear error if UTXOs loaded successfully
    } catch (error) {
      console.error('[OpReturnMint] Failed to load UTXOs:', error);
      this.utxos = [];
      this.error = 'Failed to load UTXOs: ' + (error instanceof Error ? error.message : String(error));
      this.cd.markForCheck();
    }
  }

  /**
   * Change le mode de mint (Message ou STONES)
   */
  async setMode(mode: 'message' | 'stones'): Promise<void> {
    this.mode = mode;
    if (mode === 'stones') {
      this.message = ''; // Réinitialiser message pour STONES
    }
    if (this.isConnected) {
      await this.updatePreview();
    }
    this.cd.markForCheck();
  }

  /**
   * Met à jour le preview de la transaction
   */
  async updatePreview(): Promise<void> {
    console.log('[OpReturnMint] updatePreview called', {
      isConnected: this.isConnected,
      walletAddress: this.walletAddress,
      utxosLength: this.utxos.length,
      mode: this.mode,
      messageLength: this.message.length
    });

    if (!this.isConnected || !this.walletAddress) {
      console.log('[OpReturnMint] Preview skipped: not connected or no address');
      this.psbtPreview = null;
      this.cd.markForCheck();
      return;
    }

    if (this.utxos.length === 0) {
      console.warn('[OpReturnMint] Preview skipped: no UTXOs available');
      this.psbtPreview = null;
      this.error = 'No UTXOs available. Please ensure your wallet has funds.';
      this.cd.markForCheck();
      return;
    }

    try {
      let psbt: PSBTResult;

      if (this.mode === 'message') {
        if (!this.message.trim()) {
          console.log('[OpReturnMint] Preview skipped: no message');
          this.psbtPreview = null;
          this.cd.markForCheck();
          return;
        }
        console.log('[OpReturnMint] Building OP_RETURN PSBT for message...');
        psbt = await this.psbtBuilder.buildOpReturnPSBT({
          message: this.message,
          userAddress: this.walletAddress,
          platformFeeAddress: PLATFORM_CONFIG.FEE_ADDRESS,
          feeRate: this.feeRate,
          utxos: this.utxos
        });
      } else {
        // STONES
        console.log('[OpReturnMint] Building STONES PSBT...');
        psbt = await this.psbtBuilder.buildStonesPSBT({
          userAddress: this.walletAddress,
          platformFeeAddress: PLATFORM_CONFIG.FEE_ADDRESS,
          feeRate: this.feeRate,
          utxos: this.utxos
        });
      }

      console.log('[OpReturnMint] PSBT preview generated:', psbt);
      this.psbtPreview = psbt;
      this.estimatedFee = psbt.fee;
      this.estimatedSize = psbt.estimatedSize;
      this.inputCount = psbt.inputs.length;
      this.error = null; // Clear any previous errors
    } catch (error: any) {
      console.error('[OpReturnMint] Preview error:', error);
      this.psbtPreview = null;
      this.error = 'Failed to generate transaction preview: ' + (error.message || error.toString());
    } finally {
      this.cd.markForCheck();
    }
  }

  /**
   * Mint le message ou STONES
   */
  async mint(): Promise<void> {
    if (!this.canMint) {
      return;
    }

    try {
      this.isLoading = true;
      this.error = null;
      this.success = false;
      this.cd.markForCheck();

      // Valider inputs
      const validation = this.validateInputs();
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      // Construire PSBT
      let psbt: PSBTResult;
      if (this.mode === 'message') {
        psbt = await this.psbtBuilder.buildOpReturnPSBT({
          message: this.message,
          userAddress: this.walletAddress,
          platformFeeAddress: PLATFORM_CONFIG.FEE_ADDRESS,
          feeRate: this.feeRate,
          utxos: this.utxos
        });
      } else {
        psbt = await this.psbtBuilder.buildStonesPSBT({
          userAddress: this.walletAddress,
          platformFeeAddress: PLATFORM_CONFIG.FEE_ADDRESS,
          feeRate: this.feeRate,
          utxos: this.utxos
        });
      }

      // Valider PSBT
      const psbtValidation = this.psbtValidator.validatePSBT(psbt.psbtHex);
      if (!psbtValidation.valid) {
        throw new Error(`PSBT validation failed: ${psbtValidation.errors.join(', ')}`);
      }

      // Signer et diffuser
      const txid = await this.signAndBroadcast(psbt.psbtHex);

      // Succès
      this.txid = txid;
      this.txUrl = `${PLATFORM_CONFIG.EXPLORER_URL}/tx/${txid}`;
      this.success = true;
      
      // Recharger UTXOs
      await this.loadUTXOs();
      await this.updatePreview();
    } catch (error: any) {
      this.error = error.message || 'Failed to mint';
      console.error('[OpReturnMint] Mint error:', error);
    } finally {
      this.isLoading = false;
      this.cd.markForCheck();
    }
  }

  /**
   * Signe et diffuse la transaction
   */
  private async signAndBroadcast(psbtHex: string): Promise<string> {
    // 1. Signer via LaserEyes
    const signedPsbtHex = await this.laserEyesService.signPsbt(psbtHex);

    // 2. Extraire transaction signée
    const bitcoin = await import('bitcoinjs-lib');
    const signedPsbt = bitcoin.Psbt.fromHex(signedPsbtHex);
    
    // 3. Finaliser tous les inputs avant d'extraire la transaction
    console.log('[OpReturnMint] Finalizing PSBT inputs...');
    try {
      signedPsbt.finalizeAllInputs();
      console.log('[OpReturnMint] PSBT finalized successfully');
    } catch (error: any) {
      console.error('[OpReturnMint] Error finalizing PSBT:', error);
      // Si le PSBT est déjà finalisé, continuer quand même
      if (!error.message || !error.message.includes('already finalized')) {
        throw new Error(`Failed to finalize PSBT: ${error.message}`);
      }
    }
    
    // 4. Extraire la transaction finalisée
    const tx = signedPsbt.extractTransaction();
    const txHex = tx.toHex();
    const txid = tx.getId();
    
    console.log('[OpReturnMint] Transaction extracted:', { 
      txid: txid,
      txHex: txHex,
      txHexLength: txHex.length,
      inputsCount: tx.ins.length,
      outputsCount: tx.outs.length
    });
    
    // Afficher le hex complet pour debug
    console.log('[OpReturnMint] ========== TRANSACTION HEX (for debug) ==========');
    console.log(txHex);
    console.log('[OpReturnMint] ========== END TRANSACTION HEX ==========');

    // 5. Diffuser via API (utiliser ApiService comme les autres composants)
    console.log('[OpReturnMint] Broadcasting transaction via ApiService...');
    try {
      const txid = await this.apiService.postTransaction$(txHex).toPromise();
      console.log('[OpReturnMint] Transaction broadcasted successfully:', txid);
      if (!txid) {
        throw new Error('Failed to broadcast transaction: No TXID returned');
      }
      return txid;
    } catch (error: any) {
      console.error('[OpReturnMint] Broadcast error:', error);
      if (typeof error.error === 'string') {
        const matchText = error.error.replace(/\\/g, '').match('"message":"(.*?)"');
        throw new Error('Failed to broadcast transaction: ' + (matchText && matchText[1] || error.error));
      } else if (error.message) {
        throw new Error('Failed to broadcast transaction: ' + error.message);
      }
      throw error;
    }
  }

  /**
   * Valide les inputs utilisateur
   */
  private validateInputs(): { valid: boolean; error?: string } {
    if (!this.isConnected) {
      return { valid: false, error: 'Wallet not connected' };
    }

    if (this.mode === 'message' && !this.message.trim()) {
      return { valid: false, error: 'Message cannot be empty' };
    }

    if (this.utxos.length === 0) {
      return { valid: false, error: 'No UTXOs available' };
    }

    return { valid: true };
  }

  /**
   * Vérifie si le mint est possible
   */
  get canMint(): boolean {
    const canMintResult = this.checkCanMint();
    console.log('[OpReturnMint] canMint check:', {
      result: canMintResult,
      isConnected: this.isConnected,
      isLoading: this.isLoading,
      mode: this.mode,
      hasPreview: !!this.psbtPreview,
      hasMessage: !!this.message.trim(),
      utxosCount: this.utxos.length
    });
    return canMintResult;
  }

  private checkCanMint(): boolean {
    if (!this.isConnected || this.isLoading) {
      return false;
    }

    // Vérifier qu'on a des UTXOs
    if (this.utxos.length === 0) {
      return false;
    }

    // Pour STONES, on peut mint si on a un preview
    if (this.mode === 'stones') {
      return !!this.psbtPreview;
    }

    // Pour message, on a besoin d'un message ET d'un preview
    if (this.mode === 'message') {
      return !!this.message.trim() && !!this.psbtPreview;
    }

    return false;
  }

  /**
   * Détecte le type d'adresse utilisateur
   */
  private detectUserAddressType(): AddressType {
    if (!this.walletAddress) {
      return 'unknown';
    }
    return this.sizeCalculator.detectAddressType(this.walletAddress);
  }
}

