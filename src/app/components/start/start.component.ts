import { Component, ElementRef, HostListener, OnInit, OnDestroy, ViewChild, Input, ChangeDetectorRef, ChangeDetectionStrategy, AfterViewChecked } from '@angular/core';
import { Subscription, BehaviorSubject } from 'rxjs';
import { MarkBlockState, StateService } from '@app/services/state.service';
import { Recommendedfees } from '@interfaces/websocket.interface';
import { specialBlocks } from '@app/app.constants';
import { BlockExtended } from '@interfaces/node-api.interface';
import { Router, ActivatedRoute, NavigationEnd } from '@angular/router';
import { handleDemoRedirect } from '@app/shared/common.utils';
import { map, filter, take } from 'rxjs/operators';
import { LaserEyesService } from '@app/services/lasereyes.service';
import { OpReturnPsbtBuilderService } from '@app/services/op-return-psbt-builder.service';
import { ApiService } from '@app/services/api.service';
import { PLATFORM_CONFIG } from '@app/config/platform.config';
import { FormsModule } from '@angular/forms';

@Component({
    selector: 'app-start',
    templateUrl: './start.component.html',
    styleUrls: ['./start.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class StartComponent implements OnInit, AfterViewChecked, OnDestroy {
  @Input() showLoadingIndicator = false;

  interval = 60;
  colors = ['#5E35B1', '#ffffff'];

  countdown = 0;
  specialEvent = false;
  eventName = '';
  mouseDragStartX: number;
  blockchainScrollLeftInit: number;
  timeLtrSubscription: Subscription;
  timeLtr: boolean = this.stateService.timeLtr.value;
  chainTipSubscription: Subscription;
  chainTip: number = -1;
  tipIsSet: boolean = false;
  lastMark: MarkBlockState;
  markBlockSubscription: Subscription;
  blockCounterSubscription: Subscription;
  @ViewChild('blockchainWrapper', { static: true }) blockchainWrapper: ElementRef;
  @ViewChild('blockchainContainer') blockchainContainer: ElementRef;
  @ViewChild('messageInput', { static: false }) messageInput: ElementRef<HTMLTextAreaElement>;
  resetScrollSubscription: Subscription;

  isMobile: boolean = false;
  isiOS: boolean = false;
  blockWidth = 155;
  dynamicBlocksAmount: number = 8;
  blockCount: number = 0;
  blocksPerPage: number = 1;
  pageWidth: number;
  firstPageWidth: number;
  minScrollWidth: number = 40 + (155 * (8 + (2 * Math.ceil(window.innerWidth / 155))));
  currentScrollWidth: number = null;
  pageIndex: number = 0;
  pages: any[] = [];
  pendingMark: number | null = null;
  pendingOffset: number | null = null;
  lastUpdate: number = 0;
  lastMouseX: number;
  velocity: number = 0;
  mempoolOffset: number = null;
  mempoolWidth: number = 0;
  scrollLeft: number = null;

  chainWidth: number = window.innerWidth;

  hasMenu = false;

  // OP_RETURN Search
  opReturnSearchTerm$ = new BehaviorSubject<string | null>(null);
  private queryParamsSubscription: Subscription;
  isHomepage$ = new BehaviorSubject<boolean>(true);

  // Mint Popups
  showWriteMessagePopup = false;
  showMintStonesPopup = false;
  isWalletConnected = false; // Toujours initialiser à false
  isWalletConnectedForStones = false; // Toujours initialiser à false
  writeMessageText = '';
  isMinting = false;
  isMintingStones = false;
  
  // Toast notifications
  showToast = false;
  toastMessage = '';
  toastType: 'success' | 'error' = 'success';
  toastTxid: string | null = null;
  // Liste complète de tous les wallets supportés par LaserEyes
  private allWallets = [
    { id: 'unisat', name: 'UniSat', providerId: 'unisat' },
    { id: 'xverse', name: 'Xverse', providerId: 'xverse' },
    { id: 'leather', name: 'Leather', providerId: 'leather' },
    { id: 'okx', name: 'OKX', providerId: 'okx' },
    { id: 'phantom', name: 'Phantom', providerId: 'phantom' },
    { id: 'oyl', name: 'OYL', providerId: 'oyl' },
    { id: 'magic-eden', name: 'Magic Eden', providerId: 'magic_eden' },
    { id: 'wizz', name: 'Wizz', providerId: 'wizz' },
    { id: 'orange', name: 'Orange', providerId: 'orange' },
    { id: 'op_net', name: 'OP Net', providerId: 'op_net' }
  ];

  // Wallets disponibles (filtrés selon ceux détectés)
  availableWallets: { id: string; name: string }[] = [];

  // Exposer PLATFORM_CONFIG pour le template
  PLATFORM_CONFIG = PLATFORM_CONFIG;

  constructor(
    public stateService: StateService,
    private cd: ChangeDetectorRef,
    public router: Router,
    private route: ActivatedRoute,
    private laserEyesService: LaserEyesService,
    private psbtBuilder: OpReturnPsbtBuilderService,
    private apiService: ApiService
  ) {
    this.isiOS = ['iPhone','iPod','iPad'].includes((navigator as any)?.userAgentData?.platform || navigator.platform);
    if (this.stateService.network === '') {
      this.hasMenu = true;
    }
  }

  async ngOnInit() {
    handleDemoRedirect(this.route, this.router);

    // Initialiser LaserEyes si pas déjà fait
    if (!this.laserEyesService.isInitialized()) {
      try {
        await this.laserEyesService.initialize();
        console.log('[Start] LaserEyes initialized');
      } catch (error) {
        console.error('[Start] Failed to initialize LaserEyes:', error);
      }
    }

    // Filtrer les wallets pour n'afficher que ceux détectés
    // Attendre un peu pour que LaserEyes détecte les wallets
    setTimeout(() => {
      this.updateAvailableWallets();
    }, 500);

    this.firstPageWidth = 40 + (this.blockWidth * this.dynamicBlocksAmount);
    this.blockCounterSubscription = this.stateService.blocks$.subscribe((blocks) => {
      this.blockCount = blocks.length;
      this.dynamicBlocksAmount = Math.min(this.blockCount, this.stateService.env.KEEP_BLOCKS_AMOUNT, 8);
      this.firstPageWidth = 40 + (this.blockWidth * this.dynamicBlocksAmount);
      this.minScrollWidth = 40 + (8 * this.blockWidth) + (this.pageWidth * 2);
      if (this.blockCount <= Math.min(8, this.stateService.env.KEEP_BLOCKS_AMOUNT)) {
        this.onResize();
      }
    });
    this.onResize();
    this.updatePages();
    this.timeLtrSubscription = this.stateService.timeLtr.subscribe((ltr) => {
      this.timeLtr = !!ltr;
    });
    this.chainTipSubscription = this.stateService.chainTip$.subscribe((height) => {
      this.chainTip = height;
      this.tipIsSet = true;
      this.updatePages();
      this.applyPendingMarkArrow();
    });
    this.markBlockSubscription = this.stateService.markBlock$.subscribe((mark) => {
      let blockHeight;
      let newMark = true;
      if (mark?.blockHeight != null) {
        if (this.lastMark?.blockHeight === mark.blockHeight) {
          newMark = false;
        }
        blockHeight = mark.blockHeight;
      } else if (mark?.mempoolBlockIndex != null) {
        if (this.lastMark?.mempoolBlockIndex === mark.mempoolBlockIndex || (mark.txid && this.lastMark?.txid === mark.txid)) {
          newMark = false;
        }
        blockHeight = -1 - mark.mempoolBlockIndex;
      } else if (mark?.mempoolPosition?.block != null) {
        if (this.lastMark?.txid === mark.txid) {
          newMark = false;
        }
        blockHeight = -1 - mark.mempoolPosition.block;
      }
      this.lastMark = mark;
      if (blockHeight != null) {
        if (this.tipIsSet) {
          let scrollToHeight = blockHeight;
          if (blockHeight < 0) {
            scrollToHeight = this.chainTip - blockHeight;
          }
          if (newMark && !this.blockInViewport(scrollToHeight)) {
            this.scrollToBlock(scrollToHeight);
          }
        }
        if (!this.tipIsSet || (blockHeight < 0 && this.mempoolOffset == null)) {
          this.pendingMark = blockHeight;
        }
      }
    });
    this.stateService.blocks$
      .subscribe((blocks: BlockExtended[]) => {
        this.countdown = 0;
        const block = blocks[0];
        if (!block) {
          return;
        }

        for (const sb in specialBlocks) {
          if (specialBlocks[sb].networks.includes(this.stateService.network || 'mainnet')) {
            const height = parseInt(sb, 10);
            const diff = height - block.height;
            if (diff > 0 && diff <= 1008) {
              this.countdown = diff;
              this.eventName = specialBlocks[sb].labelEvent;
            }
          }
        }
        for (const block of blocks) {
          if (specialBlocks[block.height] && specialBlocks[block.height].networks.includes(this.stateService.network || 'mainnet')) {
            this.specialEvent = true;
            this.eventName = specialBlocks[block.height].labelEventCompleted;
          }
          if (specialBlocks[block.height - 8] && specialBlocks[block.height - 8].networks.includes(this.stateService.network || 'mainnet')) {
            this.specialEvent = false;
            this.eventName = '';
          }
        }
      });
    this.resetScrollSubscription = this.stateService.resetScroll$.subscribe(reset => {
      if (reset) {
        this.resetScroll();
        this.stateService.resetScroll$.next(false);
      } 
    });

    // Détecter si on est sur la homepage
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => {
        const url = this.router.url.split('?')[0]; // Enlever les query params
        return url === '/' || url === '';
      })
    ).subscribe(isHomepage => {
      this.isHomepage$.next(isHomepage);
      this.cd.markForCheck();
    });
    
    // Initialiser isHomepage$ avec la route actuelle
    const currentUrl = this.router.url.split('?')[0];
    this.isHomepage$.next(currentUrl === '/' || currentUrl === '');
    
    // Écouter les query params pour mettre à jour opReturnSearchTerm$
    this.queryParamsSubscription = this.route.queryParams.pipe(
      map(params => params['search'] || null)
    ).subscribe(searchTerm => {
      this.opReturnSearchTerm$.next(searchTerm);
      this.cd.markForCheck();
    });
  }

  ngAfterViewChecked(): void {
    if (this.currentScrollWidth !== this.blockchainContainer?.nativeElement?.scrollWidth) {
      this.currentScrollWidth = this.blockchainContainer?.nativeElement?.scrollWidth;
      if (this.pendingOffset != null) {
        const delta = this.pendingOffset - (this.mempoolOffset || 0);
        this.mempoolOffset = this.pendingOffset;
        this.currentScrollWidth = this.blockchainContainer?.nativeElement?.scrollWidth;
        this.pendingOffset = null;
        this.addConvertedScrollOffset(delta);
        this.applyPendingMarkArrow();
      } else {
        this.applyScrollLeft();
      }
    }
  }

  onMempoolOffsetChange(offset): void {
    if (offset !== this.mempoolOffset) {
      this.pendingOffset = offset;
    }
  }

  applyScrollLeft(): void {
    if (this.blockchainContainer?.nativeElement?.scrollWidth) {
      let lastScrollLeft = null;
      if (!this.timeLtr) {
        while (this.scrollLeft < 0 && this.shiftPagesForward() && lastScrollLeft !== this.scrollLeft) {
          lastScrollLeft = this.scrollLeft;
          this.scrollLeft += this.pageWidth;
        }
        lastScrollLeft = null;
        while (this.scrollLeft > this.blockchainContainer.nativeElement.scrollWidth && this.shiftPagesBack() && lastScrollLeft !== this.scrollLeft) {
          lastScrollLeft = this.scrollLeft;
          this.scrollLeft -= this.pageWidth;
        }
      }
      this.blockchainContainer.nativeElement.scrollLeft = this.scrollLeft;
    }
    this.cd.detectChanges();
  }

  applyPendingMarkArrow(): void {
    if (this.pendingMark != null && this.pendingMark <= this.chainTip) {
      if (this.pendingMark < 0) {
        this.scrollToBlock(this.chainTip - this.pendingMark);
      } else {
        this.scrollToBlock(this.pendingMark);
      }
      this.pendingMark = null;
    }
  }

  @HostListener('window:resize', ['$event'])
  onResize(): void {
    this.chainWidth = window.innerWidth;
    this.isMobile = this.chainWidth <= 767.98;
    let firstVisibleBlock;
    let offset;
    this.pages.forEach(page => {
      const left = page.offset - this.getConvertedScrollOffset(this.scrollLeft);
      const right = left + this.pageWidth;
      if (left <= 0 && right > 0) {
        const blockIndex = Math.max(0, Math.floor(left / -this.blockWidth));
        firstVisibleBlock = page.height - blockIndex;
        offset = left + (blockIndex * this.blockWidth);
      }
    });

    this.blocksPerPage = Math.ceil(this.chainWidth / this.blockWidth);
    this.pageWidth = this.blocksPerPage * this.blockWidth;
    this.minScrollWidth = 40 + (8 * this.blockWidth) + (this.pageWidth * 2);

    if (firstVisibleBlock != null) {
      this.scrollToBlock(firstVisibleBlock, offset + (this.isMobile ? this.blockWidth : 0));
    } else {
      this.updatePages();
    }
    this.cd.markForCheck();
  }

  onMouseDown(event: MouseEvent) {
    if (!(event.which > 1 || event.button > 0)) {
      this.mouseDragStartX = event.clientX;
      this.resetMomentum(event.clientX);
      this.blockchainScrollLeftInit = this.scrollLeft;
    }
  }
  onPointerDown(event: PointerEvent) {
    if (this.isiOS) {
      event.preventDefault();
      this.onMouseDown(event);
    }
  }
  onDragStart(event: MouseEvent) { // Ignore Firefox annoying default drag behavior
    event.preventDefault();
  }
  onTouchMove(event: TouchEvent) {
    // disable native scrolling on iOS
    if (this.isiOS) {
      event.preventDefault();
    }
  }

  // We're catching the whole page event here because we still want to scroll blocks
  // even if the mouse leave the blockchain blocks container. Same idea for mouseup below.
  @HostListener('document:mousemove', ['$event'])
  onMouseMove(event: MouseEvent): void {
    if (this.mouseDragStartX != null) {
      this.updateVelocity(event.clientX);
      this.stateService.setBlockScrollingInProgress(true);
      this.scrollLeft = this.blockchainScrollLeftInit + this.mouseDragStartX - event.clientX;
      this.applyScrollLeft();
    }
  }
  @HostListener('document:mouseup', [])
  onMouseUp() {
    this.mouseDragStartX = null;
    this.animateMomentum();
  }
  @HostListener('document:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (this.isiOS) {
      this.onMouseMove(event);
    }
  }
  @HostListener('document:pointerup', [])
  @HostListener('document:pointercancel', [])
  onPointerUp() {
    if (this.isiOS) {
      this.onMouseUp();
    }
  }

  resetMomentum(x: number) {
    this.lastUpdate = performance.now();
    this.lastMouseX = x;
    this.velocity = 0;
  }

  updateVelocity(x: number) {
    const now = performance.now();
    let dt = now - this.lastUpdate;
    if (dt > 0) {
      this.lastUpdate = now;
      const velocity = (x - this.lastMouseX) / dt;
      this.velocity = (0.8 * this.velocity) + (0.2 * velocity);
      this.lastMouseX = x;
    }
  }

  animateMomentum() {
    this.lastUpdate = performance.now();
    requestAnimationFrame(() => {
      const now = performance.now();
      const dt = now - this.lastUpdate;
      this.lastUpdate = now;
      if (Math.abs(this.velocity) < 0.005) {
        this.stateService.setBlockScrollingInProgress(false);
      } else {
        const deceleration = Math.max(0.0025, 0.001 * this.velocity * this.velocity) * (this.velocity > 0 ? -1 : 1);
        const displacement = (this.velocity * dt) - (0.5 * (deceleration * dt * dt));
        const dv = (deceleration * dt);
        if ((this.velocity < 0 && dv + this.velocity > 0) || (this.velocity > 0 && dv + this.velocity < 0)) {
          this.velocity = 0;
        } else {
          this.velocity += dv;
        }
        this.scrollLeft -= displacement;
        this.applyScrollLeft();
        this.animateMomentum();
      }
    });
  }

  onScroll(e) {
    if (this.blockchainContainer?.nativeElement?.scrollLeft == null) {
      return;
    }
    
    // Vérifier que pages est initialisé et contient au moins une page
    if (!this.pages || this.pages.length === 0) {
      return;
    }
    
    this.scrollLeft = this.blockchainContainer?.nativeElement?.scrollLeft;
    const middlePage = this.pageIndex === 0 ? this.pages[0] : this.pages[1];
    
    // Vérifier que middlePage existe et a une propriété offset
    if (!middlePage || middlePage.offset == null) {
      return;
    }
    
    // compensate for css transform
    const translation = (this.isMobile ? this.chainWidth * 0.95 : this.chainWidth * 0.5);
    const backThreshold = middlePage.offset + (this.pageWidth * 0.5) + translation;
    const forwardThreshold = middlePage.offset - (this.pageWidth * 0.5) + translation;
    this.scrollLeft = this.blockchainContainer.nativeElement.scrollLeft;
    const offsetScroll = this.getConvertedScrollOffset(this.scrollLeft);
    if (offsetScroll > backThreshold) {
      if (this.shiftPagesBack()) {
        this.addConvertedScrollOffset(-this.pageWidth);
        this.blockchainScrollLeftInit -= this.pageWidth;
      }
    } else if (offsetScroll < forwardThreshold) {
      if (this.shiftPagesForward()) {
        this.addConvertedScrollOffset(this.pageWidth);
        this.blockchainScrollLeftInit += this.pageWidth;
      }
    }
  }

  scrollToBlock(height, blockOffset = 0) {
    if (this.isMobile) {
      blockOffset -= this.blockWidth;
    }
    const viewingPageIndex = this.getPageIndexOf(height);
    const pages = [];
    this.pageIndex = Math.max(viewingPageIndex - 1, 0);
    let viewingPage = this.getPageAt(viewingPageIndex);
    const isLastPage = viewingPage.height <= 0;
    if (isLastPage) {
      this.pageIndex = Math.max(viewingPageIndex - 2, 0);
      viewingPage = this.getPageAt(viewingPageIndex);
    }
    const left = viewingPage.offset - this.getConvertedScrollOffset(this.scrollLeft);
    const blockIndex = viewingPage.height - height;
    const targetOffset = (this.blockWidth * blockIndex) + left;
    const deltaOffset = targetOffset - blockOffset;

    if (isLastPage) {
      pages.push(this.getPageAt(viewingPageIndex - 2));
    }
    if (viewingPageIndex > 1) {
      pages.push(this.getPageAt(viewingPageIndex - 1));
    }
    if (viewingPageIndex > 0) {
      pages.push(viewingPage);
    }
    if (!isLastPage) {
      pages.push(this.getPageAt(viewingPageIndex + 1));
    }
    if (viewingPageIndex === 0) {
      pages.push(this.getPageAt(viewingPageIndex + 2));
    }

    this.pages = pages;
    this.addConvertedScrollOffset(deltaOffset);
  }

  updatePages() {
    const pages = [];
    if (this.pageIndex > 0) {
      pages.push(this.getPageAt(this.pageIndex));
    }
    pages.push(this.getPageAt(this.pageIndex + 1));
    pages.push(this.getPageAt(this.pageIndex + 2));
    this.pages = pages;
    this.cd.markForCheck();
  }

  shiftPagesBack(): boolean {
    const nextPage = this.getPageAt(this.pageIndex + 3);
    if (nextPage.height >= 0) {
      this.pageIndex++;
      this.pages.forEach(page => page.offset -= this.pageWidth);
      if (this.pageIndex !== 1) {
        this.pages.shift();
      }
      this.pages.push(this.getPageAt(this.pageIndex + 2));
     return true;
    } else {
      return false;
    }
  }

  shiftPagesForward(): boolean {
    if (this.pageIndex > 0) {
      this.pageIndex--;
      this.pages.forEach(page => page.offset += this.pageWidth);
      this.pages.pop();
      if (this.pageIndex) {
        this.pages.unshift(this.getPageAt(this.pageIndex));
      }
      return true;
    }
    return false;
  }

  getPageAt(index: number) {
    const height = this.chainTip - this.dynamicBlocksAmount - ((index - 1) * this.blocksPerPage);
    return {
      offset: this.firstPageWidth + (this.pageWidth * (index - 1 - this.pageIndex)),
      height: height,
      depth: this.chainTip - height,
      index: index,
    };
  }

  resetScroll(): void {
    this.scrollToBlock(this.chainTip);
    this.setScrollLeft(0);
  }

  getPageIndexOf(height: number): number {
    const delta = this.chainTip - this.dynamicBlocksAmount - height;
    return Math.max(0, Math.floor(delta / this.blocksPerPage) + 1);
  }

  blockInViewport(height: number): boolean {
    const firstHeight = this.pages[0].height;
    const translation = (this.isMobile ? this.chainWidth * 0.95 : this.chainWidth * 0.5);
    const firstX = this.pages[0].offset - this.getConvertedScrollOffset(this.scrollLeft) + translation;
    const xPos = firstX + ((firstHeight - height) * 155);
    return xPos > -55 && xPos < (this.chainWidth - 100);
  }

  getConvertedScrollOffset(scrollLeft): number {
    if (this.timeLtr) {
      return -(scrollLeft || 0) - (this.mempoolOffset || 0);
    } else {
      return (scrollLeft || 0) - (this.mempoolOffset || 0);
    }
  }

  setScrollLeft(offset: number): void {
    if (this.timeLtr) {
      this.scrollLeft = offset - (this.mempoolOffset || 0);
    } else {
      this.scrollLeft = offset + (this.mempoolOffset || 0);
    }
    this.applyScrollLeft();
  }

  addConvertedScrollOffset(offset: number): void {
    if (this.timeLtr) {
      this.scrollLeft -= offset;
    } else {
      this.scrollLeft += offset;
    }
    this.applyScrollLeft();
  }

  onOpReturnSearch(term: string): void {
    // Navigate to home with search query param
    this.router.navigate(['/'], { 
      queryParams: { search: term },
      queryParamsHandling: 'merge'
    });
  }

  // Mint Popup Methods
  openWriteMessagePopup() {
    this.showWriteMessagePopup = true;
    // Toujours vérifier l'état de connexion à l'ouverture
    const isConnected = this.laserEyesService.isConnected();
    console.log('[Start] Opening Write Message popup, wallet connected:', isConnected);
    this.isWalletConnected = isConnected;
    // Réinitialiser le texte si le wallet n'est pas connecté
    if (!this.isWalletConnected) {
      this.writeMessageText = '';
    }
    // S'assurer que availableWallets est bien défini
    console.log('[Start] Available wallets:', this.availableWallets);
    this.cd.markForCheck();
  }

  closeWriteMessagePopup() {
    this.showWriteMessagePopup = false;
    this.writeMessageText = '';
    // Réinitialiser l'état de connexion pour forcer l'affichage de la liste des wallets à la prochaine ouverture
    // (sauf si le wallet est toujours connecté)
    this.isWalletConnected = this.laserEyesService.isConnected();
    this.cd.markForCheck();
  }

  openMintStonesPopup() {
    this.showMintStonesPopup = true;
    const isConnected = this.laserEyesService.isConnected();
    console.log('[Start] Opening Mint Stones popup, wallet connected:', isConnected);
    this.isWalletConnectedForStones = isConnected;
    if (this.isWalletConnectedForStones) {
      this.mintStonesDirectly();
    }
    // S'assurer que availableWallets est bien défini
    console.log('[Start] Available wallets:', this.availableWallets);
    this.cd.markForCheck();
  }

  closeMintStonesPopup() {
    this.showMintStonesPopup = false;
    this.isMintingStones = false;
    this.cd.markForCheck();
  }

  async connectWalletForMessage(walletId: string) {
    try {
      // Initialiser LaserEyes si pas déjà fait
      if (!this.laserEyesService.isInitialized()) {
        await this.laserEyesService.initialize();
      }
      
      await this.laserEyesService.connectWallet(walletId);
      this.isWalletConnected = this.laserEyesService.isConnected();
      this.cd.markForCheck();
      
      // Attendre que la vue soit mise à jour avant de focus
      // Utiliser requestAnimationFrame pour s'assurer que le DOM est prêt
      setTimeout(() => {
        this.cd.detectChanges(); // Forcer la détection de changement
        // Essayer avec ViewChild d'abord
        if (this.messageInput && this.messageInput.nativeElement) {
          this.messageInput.nativeElement.focus();
          this.messageInput.nativeElement.select(); // Sélectionner le texte si présent
        } else {
          // Fallback: utiliser querySelector si ViewChild ne fonctionne pas
          const textarea = document.querySelector('.message-textarea') as HTMLTextAreaElement;
          if (textarea) {
            textarea.focus();
            textarea.select();
          }
        }
      }, 200); // Augmenter le délai pour laisser le temps au DOM de se mettre à jour
    } catch (error) {
      console.error('[Start] Failed to connect wallet:', error);
      this.showErrorToast(`Failed to connect wallet: ${error.message || error}`);
    }
  }

  async connectWalletForStones(walletId: string) {
    try {
      // Initialiser LaserEyes si pas déjà fait
      if (!this.laserEyesService.isInitialized()) {
        await this.laserEyesService.initialize();
      }
      
      await this.laserEyesService.connectWallet(walletId);
      this.isWalletConnectedForStones = this.laserEyesService.isConnected();
      this.cd.markForCheck();
      // Mint directement après connexion
      if (this.isWalletConnectedForStones) {
        this.mintStonesDirectly();
      }
    } catch (error) {
      console.error('[Start] Failed to connect wallet:', error);
      this.showErrorToast(`Failed to connect wallet: ${error.message || error}`);
    }
  }

  showSuccessToast(message: string, txid: string) {
    this.toastMessage = message;
    this.toastType = 'success';
    this.toastTxid = txid;
    this.showToast = true;
    this.cd.markForCheck();
    
    // Auto-hide après 8 secondes
    setTimeout(() => {
      this.showToast = false;
      this.cd.markForCheck();
    }, 8000);
  }

  showErrorToast(message: string) {
    this.toastMessage = message;
    this.toastType = 'error';
    this.toastTxid = null;
    this.showToast = true;
    this.cd.markForCheck();
    
    // Auto-hide après 5 secondes
    setTimeout(() => {
      this.showToast = false;
      this.cd.markForCheck();
    }, 5000);
  }

  closeToast() {
    this.showToast = false;
    this.cd.markForCheck();
  }

  /**
   * Met à jour la liste des wallets disponibles en fonction de ceux détectés
   */
  updateAvailableWallets(): void {
    if (!this.laserEyesService.isInitialized()) {
      // Si LaserEyes n'est pas initialisé, afficher tous les wallets
      // (l'utilisateur pourra voir lesquels sont disponibles après initialisation)
      this.availableWallets = this.allWallets.map(w => ({ id: w.id, name: w.name }));
      return;
    }

    // Filtrer pour ne garder que les wallets détectés
    this.availableWallets = this.allWallets
      .filter(wallet => this.laserEyesService.isWalletDetected(wallet.providerId))
      .map(w => ({ id: w.id, name: w.name }));

    console.log('[Start] Detected wallets:', this.availableWallets.length, 'out of', this.allWallets.length);
    this.cd.markForCheck();
  }

  async mintMessage() {
    if (!this.writeMessageText.trim() || this.isMinting) return;
    
    this.isMinting = true;
    this.cd.markForCheck();
    
    try {
      // Utiliser fees courants élevés (fastestFee) pour être rapide
      const recommendedFees = await this.stateService.recommendedFees$.pipe(
        map(fees => fees || { fastestFee: 10 } as Recommendedfees), // Fallback à 10 si pas disponible
        take(1)
      ).toPromise();
      const highFeeRate = recommendedFees?.fastestFee || 10;
      console.log('[Start] Using fee rate:', highFeeRate, 'sat/vB');
      
      const address = this.laserEyesService.getAddress();
      if (!address) {
        throw new Error('No wallet address found');
      }

      const utxos = await this.laserEyesService.getUtxos();
      if (!utxos || utxos.length === 0) {
        throw new Error('No UTXOs available');
      }

      const psbtResult = await this.psbtBuilder.buildOpReturnPSBT({
        message: this.writeMessageText.trim(),
        userAddress: address,
        platformFeeAddress: PLATFORM_CONFIG.FEE_ADDRESS,
        feeRate: highFeeRate,
        utxos: utxos
      });

      const psbtHex = psbtResult.psbtHex;
      const signedPsbtHex = await this.laserEyesService.signPsbt(psbtHex);
      
      const bitcoin = await import('bitcoinjs-lib');
      const signedPsbt = bitcoin.Psbt.fromHex(signedPsbtHex);
      signedPsbt.finalizeAllInputs();
      
      const tx = signedPsbt.extractTransaction();
      const txHex = tx.toHex();
      const txid = await this.apiService.postTransaction$(txHex).toPromise();
      
      // Succès - fermer popup et afficher toast
      this.closeWriteMessagePopup();
      this.showSuccessToast('Message minted successfully!', txid);
    } catch (error: any) {
      console.error('[Start] Mint message error:', error);
      this.showErrorToast(`Failed to mint message: ${error.message || error}`);
    } finally {
      this.isMinting = false;
      this.cd.markForCheck();
    }
  }

  async mintStonesDirectly() {
    if (this.isMintingStones) return;
    
    this.isMintingStones = true;
    this.cd.markForCheck();
    
    try {
      // Utiliser fees courants élevés (fastestFee) pour être rapide
      const recommendedFees = await this.stateService.recommendedFees$.pipe(
        map(fees => fees || { fastestFee: 10 } as Recommendedfees), // Fallback à 10 si pas disponible
        take(1)
      ).toPromise();
      const highFeeRate = recommendedFees?.fastestFee || 10;
      console.log('[Start] Minting STONES with fee rate:', highFeeRate, 'sat/vB');
      
      const address = this.laserEyesService.getAddress();
      if (!address) {
        throw new Error('No wallet address found');
      }

      const utxos = await this.laserEyesService.getUtxos();
      if (!utxos || utxos.length === 0) {
        throw new Error('No UTXOs available');
      }

      const psbtResult = await this.psbtBuilder.buildStonesPSBT({
        userAddress: address,
        platformFeeAddress: PLATFORM_CONFIG.FEE_ADDRESS,
        feeRate: highFeeRate,
        utxos: utxos
      });

      const psbtHex = psbtResult.psbtHex;
      const signedPsbtHex = await this.laserEyesService.signPsbt(psbtHex);
      
      const bitcoin = await import('bitcoinjs-lib');
      const signedPsbt = bitcoin.Psbt.fromHex(signedPsbtHex);
      signedPsbt.finalizeAllInputs();
      
      const tx = signedPsbt.extractTransaction();
      const txHex = tx.toHex();
      const txid = await this.apiService.postTransaction$(txHex).toPromise();
      
      // Succès - fermer popup et afficher toast
      this.closeMintStonesPopup();
      this.showSuccessToast('STONES minted successfully!', txid);
    } catch (error: any) {
      console.error('[Start] Mint stones error:', error);
      this.showErrorToast(`Failed to mint STONES: ${error.message || error}`);
      this.isMintingStones = false;
      this.cd.markForCheck();
    }
  }

  ngOnDestroy() {
    // clean up scroll position to prevent caching wrong scroll in Firefox
    this.setScrollLeft(0);
    this.timeLtrSubscription.unsubscribe();
    this.chainTipSubscription.unsubscribe();
    this.markBlockSubscription.unsubscribe();
    this.blockCounterSubscription.unsubscribe();
    this.resetScrollSubscription.unsubscribe();
    if (this.queryParamsSubscription) {
      this.queryParamsSubscription.unsubscribe();
    }
  }
}
