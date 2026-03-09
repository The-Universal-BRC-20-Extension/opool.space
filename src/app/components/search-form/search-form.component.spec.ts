import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { SearchFormComponent } from './search-form.component';
import { whitenodeService } from '@app/services/whitenode.service';
import { TickerValidationService } from '@app/services/ticker-validation.service';
import { StateService } from '@app/services/state.service';
import { ElectrsApiService } from '@app/services/electrs-api.service';
import { ApiService } from '@app/services/api.service';
import { AssetsService } from '@app/services/assets.service';

describe('SearchFormComponent - Ticker Priority', () => {
  let component: SearchFormComponent;
  let fixture: ComponentFixture<SearchFormComponent>;
  let mockwhitenodeService: jasmine.SpyObj<whitenodeService>;
  let mockTickerValidationService: jasmine.SpyObj<TickerValidationService>;

  beforeEach(async () => {
    const whitenodeServiceSpy = jasmine.createSpyObj('whitenodeService', ['getAllTickers$']);
    const tickerValidationServiceSpy = jasmine.createSpyObj('TickerValidationService', ['validateTicker']);
    const stateServiceSpy = jasmine.createSpyObj('StateService', ['networkChanged$', 'searchText$', 'searchFocus$']);
    const electrsApiServiceSpy = jasmine.createSpyObj('ElectrsApiService', ['getAddressesByPrefix$']);
    const apiServiceSpy = jasmine.createSpyObj('ApiService', ['lightningSearch$', 'listPools$']);
    const assetsServiceSpy = jasmine.createSpyObj('AssetsService', ['getAssetsMinimalJson$']);

    // Mock des données de tickers
    const mockTickers = [
      { ticker: 'OPQT', deploy_tx_id: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 },
      { ticker: 'OPRETURN', deploy_tx_id: '4c065971bfefc9c1f6ed79937df0c3ef939615eb21995a98ca15a67de4a84b9a', holders: 34 },
      { ticker: 'BTC', deploy_tx_id: 'f9ebefe09affa4d375e2013d0426343ef3cdea247b4aa2860152731213f8f3d6', holders: 2 }
    ];

    whitenodeServiceSpy.getAllTickers$.and.returnValue(of(mockTickers));
    tickerValidationServiceSpy.validateTicker.and.returnValue(true);
    stateServiceSpy.networkChanged$ = of('mainnet');
    stateServiceSpy.searchText$ = of('');
    stateServiceSpy.searchFocus$ = of(null);
    electrsApiServiceSpy.getAddressesByPrefix$.and.returnValue(of([]));
    apiServiceSpy.lightningSearch$.and.returnValue(of({ nodes: [], channels: [] }));
    apiServiceSpy.listPools$.and.returnValue(of({ body: { pools: [] } }));
    assetsServiceSpy.getAssetsMinimalJson$ = of({});

    await TestBed.configureTestingModule({
      declarations: [SearchFormComponent],
      imports: [ReactiveFormsModule],
      providers: [
        FormBuilder,
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate', 'events']) },
        { provide: whitenodeService, useValue: whitenodeServiceSpy },
        { provide: TickerValidationService, useValue: tickerValidationServiceSpy },
        { provide: StateService, useValue: stateServiceSpy },
        { provide: ElectrsApiService, useValue: electrsApiServiceSpy },
        { provide: ApiService, useValue: apiServiceSpy },
        { provide: AssetsService, useValue: assetsServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SearchFormComponent);
    component = fixture.componentInstance;
    mockwhitenodeService = TestBed.inject(whitenodeService) as jasmine.SpyObj<whitenodeService>;
    mockTickerValidationService = TestBed.inject(TickerValidationService) as jasmine.SpyObj<TickerValidationService>;
  });

  it('should prioritize tickers in search results', () => {
    // Arrange
    const searchText = 'OP';
    component.tickers = [
      { ticker: 'OPQT', deploy_tx_id: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 },
      { ticker: 'OPRETURN', deploy_tx_id: '4c065971bfefc9c1f6ed79937df0c3ef939615eb21995a98ca15a67de4a84b9a', holders: 34 }
    ];

    // Act
    const results = component['searchLocalTickers'](searchText);

    // Assert
    expect(results).toHaveLength(2);
    expect(results[0].ticker).toBe('OPQT');
    expect(results[1].ticker).toBe('OPRETURN');
  });

  it('should return exact match first', () => {
    // Arrange
    const searchText = 'OPQT';
    component.tickers = [
      { ticker: 'OPQT', deploy_tx_id: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 },
      { ticker: 'OPRETURN', deploy_tx_id: '4c065971bfefc9c1f6ed79937df0c3ef939615eb21995a98ca15a67de4a84b9a', holders: 34 }
    ];

    // Act
    const results = component['searchLocalTickers'](searchText);

    // Assert
    expect(results).toHaveLength(1);
    expect(results[0].ticker).toBe('OPQT');
  });

  it('should validate ticker format correctly', () => {
    // Arrange
    const validTicker = 'OPQT';
    const invalidTicker = 'a1b2c3d4e5f6';
    
    mockTickerValidationService.validateTicker.and.callFake((ticker: string) => {
      return ticker === 'OPQT';
    });

    // Act
    const validResults = component['searchLocalTickers'](validTicker);
    const invalidResults = component['searchLocalTickers'](invalidTicker);

    // Assert
    expect(validResults.length).toBeGreaterThan(0);
    expect(invalidResults.length).toBe(0);
  });

  it('should return empty array for invalid ticker format', () => {
    // Arrange
    const searchText = 'a1b2c3d4e5f6';
    mockTickerValidationService.validateTicker.and.returnValue(false);

    // Act
    const results = component['searchLocalTickers'](searchText);

    // Assert
    expect(results).toHaveLength(0);
  });

  it('should handle case insensitive search', () => {
    // Arrange
    const searchText = 'opqt';
    component.tickers = [
      { ticker: 'OPQT', deploy_tx_id: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 }
    ];

    // Act
    const results = component['searchLocalTickers'](searchText);

    // Assert
    expect(results).toHaveLength(1);
    expect(results[0].ticker).toBe('OPQT');
  });
});












