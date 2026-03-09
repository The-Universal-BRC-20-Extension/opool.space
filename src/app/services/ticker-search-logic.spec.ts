import { TickerValidationService } from './ticker-validation.service';

describe('Ticker Search Logic', () => {
  let tickerValidationService: TickerValidationService;
  let mockTickers: any[];

  beforeEach(() => {
    tickerValidationService = new TickerValidationService();
    
    // Mock des tickers basé sur l'API réelle
    mockTickers = [
      { ticker: 'OPQT', deploy_tx_id: '00e63a85a43171132fe556a11aac49d31eb39efe84179f7f6c434f5b15b02a19', holders: 572 },
      { ticker: 'OPRETURN', deploy_tx_id: '4c065971bfefc9c1f6ed79937df0c3ef939615eb21995a98ca15a67de4a84b9a', holders: 34 },
      { ticker: 'BTC人生', deploy_tx_id: 'f9ebefe09affa4d375e2013d0426343ef3cdea247b4aa2860152731213f8f3d6', holders: 2 },
      { ticker: 'MIMI', deploy_tx_id: 'c648d0b4c68f1c3b1b55994ffeeeb4073d7a75bf05d9cd88d89c7bbd2ef2dca1', holders: 0 },
      { ticker: 'LMAO', deploy_tx_id: '7ae8eca3c4f110e4e3c215671678697a6a470e37e57abdc04ff7cb4223ddab38', holders: 1 }
    ];
  });

  function searchLocalTickers(searchText: string): any[] {
    if (!searchText || !tickerValidationService.validateTicker(searchText)) {
      return [];
    }

    const upperSearchText = searchText.toUpperCase();
    
    // Priorité 1: Correspondance exacte
    const exactMatch = mockTickers.find(ticker => 
      ticker.ticker.toUpperCase() === upperSearchText
    );
    
    if (exactMatch) {
      return [{
        ticker: exactMatch.ticker,
        deployTxId: exactMatch.deploy_tx_id,
        holders: exactMatch.holders
      }];
    }
    
    // Priorité 2: Commence par le texte recherché
    const startsWithMatches = mockTickers
      .filter(ticker => ticker.ticker.toUpperCase().startsWith(upperSearchText))
      .map(ticker => ({
        ticker: ticker.ticker,
        deployTxId: ticker.deploy_tx_id,
        holders: ticker.holders
      }));
    
    if (startsWithMatches.length > 0) {
      return startsWithMatches;
    }
    
    // Priorité 3: Contient le texte recherché
    return mockTickers
      .filter(ticker => ticker.ticker.toUpperCase().includes(upperSearchText))
      .map(ticker => ({
        ticker: ticker.ticker,
        deployTxId: ticker.deploy_tx_id,
        holders: ticker.holders
      }));
  }

  it('should return exact match for "OPQT"', () => {
    const results = searchLocalTickers('OPQT');
    expect(results).toHaveLength(1);
    expect(results[0].ticker).toBe('OPQT');
    expect(results[0].holders).toBe(572);
  });

  it('should return exact match for "opqt" (case insensitive)', () => {
    const results = searchLocalTickers('opqt');
    expect(results).toHaveLength(1);
    expect(results[0].ticker).toBe('OPQT');
  });

  it('should return startsWith matches for "OP"', () => {
    const results = searchLocalTickers('OP');
    expect(results.length).toBeGreaterThan(1);
    expect(results.every(r => r.ticker.startsWith('OP'))).toBe(true);
  });

  it('should return contains matches for "MI"', () => {
    const results = searchLocalTickers('MI');
    expect(results.length).toBeGreaterThan(0);
    expect(results.some(r => r.ticker === 'MIMI')).toBe(true);
  });

  it('should return empty array for hash-like input', () => {
    const results = searchLocalTickers('a1b2c3d4e5f6');
    expect(results).toHaveLength(0);
  });

  it('should return empty array for empty input', () => {
    const results = searchLocalTickers('');
    expect(results).toHaveLength(0);
  });

  it('should prioritize exact match over startsWith', () => {
    const results = searchLocalTickers('OPQT');
    expect(results).toHaveLength(1);
    expect(results[0].ticker).toBe('OPQT');
  });

  it('should prioritize startsWith over contains', () => {
    const results = searchLocalTickers('OP');
    expect(results.every(r => r.ticker.startsWith('OP'))).toBe(true);
    expect(results.some(r => r.ticker === 'OPQT')).toBe(true);
    expect(results.some(r => r.ticker === 'OPRETURN')).toBe(true);
  });
});












