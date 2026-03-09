import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SearchResultsComponent } from './search-results.component';
import { StateService } from '@app/services/state.service';

describe('SearchResultsComponent - Ticker Priority', () => {
  let component: SearchResultsComponent;
  let fixture: ComponentFixture<SearchResultsComponent>;
  let mockStateService: jasmine.SpyObj<StateService>;

  beforeEach(async () => {
    const stateServiceSpy = jasmine.createSpyObj('StateService', ['networkChanged$']);
    stateServiceSpy.networkChanged$ = of('mainnet');

    await TestBed.configureTestingModule({
      declarations: [SearchResultsComponent],
      providers: [
        { provide: StateService, useValue: stateServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SearchResultsComponent);
    component = fixture.componentInstance;
    mockStateService = TestBed.inject(StateService) as jasmine.SpyObj<StateService>;
  });

  it('should prioritize tickers in resultsFlattened', () => {
    // Arrange
    component.results = {
      searchText: 'OP',
      hashQuickMatch: 0,
      tickers: [
        { ticker: 'OPQT', deployTxId: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 },
        { ticker: 'OPRETURN', deployTxId: '4c065971bfefc9c1f6ed79937df0c3ef939615eb21995a98ca15a67de4a84b9a', holders: 34 }
      ],
      addresses: [
        { address: 'bc1q...' }
      ],
      pools: [
        { name: 'Mining Pool', slug: 'pool' }
      ],
      nodes: [
        { alias: 'Lightning Node', public_key: 'pubkey' }
      ],
      channels: [
        { short_id: '123', id: 'channel' }
      ],
      otherNetworks: []
    };

    // Act
    component.ngOnChanges();

    // Assert
    expect(component.resultsFlattened[0]).toEqual({ ticker: 'OPQT', deployTxId: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 });
    expect(component.resultsFlattened[1]).toEqual({ ticker: 'OPRETURN', deployTxId: '4c065971bfefc9c1f6ed79937df0c3ef939615eb21995a98ca15a67de4a84b9a', holders: 34 });
    expect(component.resultsFlattened[2]).toEqual({ address: 'bc1q...' });
    expect(component.resultsFlattened[3]).toEqual({ name: 'Mining Pool', slug: 'pool' });
  });

  it('should handle empty results correctly', () => {
    // Arrange
    component.results = {
      searchText: '',
      hashQuickMatch: 0,
      tickers: [],
      addresses: [],
      pools: [],
      nodes: [],
      channels: [],
      otherNetworks: []
    };

    // Act
    component.ngOnChanges();

    // Assert
    expect(component.resultsFlattened).toEqual([]);
  });

  it('should handle hashQuickMatch with tickers', () => {
    // Arrange
    component.results = {
      searchText: 'OPQT',
      hashQuickMatch: 1,
      tickers: [
        { ticker: 'OPQT', deployTxId: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 }
      ],
      addresses: [],
      pools: [],
      nodes: [],
      channels: [],
      otherNetworks: []
    };

    // Act
    component.ngOnChanges();

    // Assert
    expect(component.resultsFlattened[0]).toBe('OPQT'); // hashQuickMatch
    expect(component.resultsFlattened[1]).toEqual({ ticker: 'OPQT', deployTxId: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 });
  });

  it('should maintain correct order: hashQuickMatch, tickers, addresses, pools, nodes, channels, otherNetworks', () => {
    // Arrange
    component.results = {
      searchText: 'test',
      hashQuickMatch: 1,
      tickers: [{ ticker: 'TEST', deployTxId: 'txid', holders: 1 }],
      addresses: [{ address: 'bc1q...' }],
      pools: [{ name: 'Pool', slug: 'pool' }],
      nodes: [{ alias: 'Node', public_key: 'pubkey' }],
      channels: [{ short_id: '123', id: 'channel' }],
      otherNetworks: [{ network: 'testnet' }]
    };

    // Act
    component.ngOnChanges();

    // Assert
    expect(component.resultsFlattened[0]).toBe('test'); // hashQuickMatch
    expect(component.resultsFlattened[1]).toEqual({ ticker: 'TEST', deployTxId: 'txid', holders: 1 }); // tickers
    expect(component.resultsFlattened[2]).toEqual({ address: 'bc1q...' }); // addresses
    expect(component.resultsFlattened[3]).toEqual({ name: 'Pool', slug: 'pool' }); // pools
    expect(component.resultsFlattened[4]).toEqual({ alias: 'Node', public_key: 'pubkey' }); // nodes
    expect(component.resultsFlattened[5]).toEqual({ short_id: '123', id: 'channel' }); // channels
    expect(component.resultsFlattened[6]).toEqual({ network: 'testnet' }); // otherNetworks
  });
});












