import { Component, OnInit, OnDestroy, Input, ViewChild } from '@angular/core';
import { Router, NavigationEnd, ActivatedRoute } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { Env, StateService } from '@app/services/state.service';
import { Observable, merge, of, Subscription } from 'rxjs';
import { LanguageService } from '@app/services/language.service';
import { EnterpriseService } from '@app/services/enterprise.service';
import { NavigationService } from '@app/services/navigation.service';
import { MenuComponent } from '@components/menu/menu.component';
import { StorageService } from '@app/services/storage.service';
import { PriceService } from '@app/services/price.service';

@Component({
    selector: 'app-master-page',
    templateUrl: './master-page.component.html',
    styleUrls: ['./master-page.component.scss'],
    standalone: false
})
export class MasterPageComponent implements OnInit, OnDestroy {
  @Input() headerVisible = true;
  @Input() footerVisibleOverride: boolean | null = null;

  env: Env;
  network$: Observable<string>;
  connectionState$: Observable<number>;
  navCollapsed = false;
  isMobile = window.innerWidth <= 767.98;
  officialMempoolSpace = this.stateService.env.OFFICIAL_MEMPOOL_SPACE;
  urlLanguage: string;
  subdomain = '';
  networkPaths: { [network: string]: string };
  networkPaths$: Observable<Record<string, string>>;
  footerVisible = true;
  user: any = undefined;
  servicesEnabled = false;
  menuOpen = false;
  isDropdownVisible: boolean;
  isHomePage = false;
  hasSearchTerm = false;
  
  enterpriseInfo: any;
  enterpriseInfo$: Subscription;
  conversions$: Observable<any>;

  @ViewChild(MenuComponent)
  public menuComponent!: MenuComponent;

  constructor(
    public stateService: StateService,
    private languageService: LanguageService,
    private enterpriseService: EnterpriseService,
    private navigationService: NavigationService,
    private storageService: StorageService,
    private router: Router,
    private route: ActivatedRoute,
    private priceService: PriceService,
  ) { }

  ngOnInit(): void {
    this.env = this.stateService.env;
    this.connectionState$ = this.stateService.connectionState$;
    this.network$ = merge(of(''), this.stateService.networkChanged$);
    this.urlLanguage = this.languageService.getLanguageForUrl();
    this.subdomain = this.enterpriseService.getSubdomain();
    this.navigationService.subnetPaths.subscribe((paths) => {
      this.networkPaths = paths;
      if (this.footerVisibleOverride === null) {
        // Hide footer on home page (exact route '/')
        const isHomePage = this.router.url === '/' || this.router.url === '/mainnet' || 
                          (this.router.url.split('?')[0] === '/' && !this.router.url.includes('/blocks') && !this.router.url.includes('/tx'));
        if (paths.mainnet.indexOf('docs') > -1 || isHomePage) {
          this.footerVisible = false;
        } else {
          this.footerVisible = true;
        }
      } else {
        this.footerVisible = this.footerVisibleOverride;
      }
    });
    
    // Also listen to route changes to update footer visibility and homepage state
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        const url = event.url.split('?')[0]; // Enlever les query params
        this.isHomePage = url === '/' || url === '/mainnet' || 
                          (url === '/' && !event.url.includes('/blocks') && !event.url.includes('/tx'));
        if (this.footerVisibleOverride === null) {
          this.footerVisible = !this.isHomePage;
        }
      }
    });
    
    // Initialiser isHomePage avec la route actuelle
    const currentUrl = this.router.url.split('?')[0];
    this.isHomePage = currentUrl === '/' || currentUrl === '/mainnet' || 
                      (currentUrl === '/' && !this.router.url.includes('/blocks') && !this.router.url.includes('/tx'));
    
    // Écouter les query params pour détecter la recherche
    this.route.queryParams.pipe(
      map(params => !!params['search'] && params['search'].trim().length > 0)
    ).subscribe(hasSearch => {
      this.hasSearchTerm = hasSearch;
    });
    
    // Initialiser hasSearchTerm avec les query params actuels
    const currentParams = this.route.snapshot.queryParams;
    this.hasSearchTerm = !!currentParams['search'] && currentParams['search'].trim().length > 0;
    this.enterpriseInfo$ = this.enterpriseService.info$.subscribe(info => {
      this.enterpriseInfo = info;
    });
    
    this.servicesEnabled = this.officialMempoolSpace && this.stateService.env.ACCELERATOR === true && this.stateService.network === '';
    this.refreshAuth();

    const isServicesPage = this.router.url.includes('/services/');
    this.menuOpen = isServicesPage && !this.isSmallScreen();
    this.setDropdownVisibility();
    this.conversions$ = this.stateService.conversions$.asObservable();
  }

  setDropdownVisibility(): void {
    const networks = [
      this.env.TESTNET_ENABLED,
      this.env.TESTNET4_ENABLED,
      this.env.SIGNET_ENABLED,
      this.env.LIQUID_ENABLED,
      this.env.LIQUID_TESTNET_ENABLED,
      this.env.MAINNET_ENABLED,
    ];
    const enabledNetworksCount = networks.filter((networkEnabled) => networkEnabled).length;
    this.isDropdownVisible = enabledNetworksCount > 1;
  }

  collapse(): void {
    this.navCollapsed = !this.navCollapsed;
  }

  isSmallScreen(): boolean {
    return window.innerWidth <= 767.98;
  }

  onResize(): void {
    this.isMobile = this.isSmallScreen();
  }

  brandClick(e): void {
    this.stateService.resetScroll$.next(true);
  }

  onLoggedOut(): void {
    this.refreshAuth();
  }

  refreshAuth(): void {
    this.user = this.storageService.getAuth()?.user ?? null;
  }

  hamburgerClick(event): void {
    if (this.menuComponent) {
      this.menuComponent.hamburgerClick();
      this.menuOpen = this.menuComponent.navOpen;
      event.stopPropagation();
    }
  }

  menuToggled(isOpen: boolean): void {
    this.menuOpen = isOpen;
  }

  ngOnDestroy(): void {
    if (this.enterpriseInfo$) {
      this.enterpriseInfo$.unsubscribe();
    }
  }

}
