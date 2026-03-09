import { TestBed } from '@angular/core/testing';
import { TickerValidationService } from './ticker-validation.service';

describe('TickerValidationService', () => {
  let service: TickerValidationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(TickerValidationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should validate valid tickers', () => {
    expect(service.validateTicker('BTC')).toBe(true);
    expect(service.validateTicker('OPQT')).toBe(true);
    expect(service.validateTicker('LOL')).toBe(true);
    expect(service.validateTicker('ABCDEFGHIJKLMNOPQRSTUVWXYZ123456')).toBe(true); // 31 chars
  });

  it('should reject hash-like strings', () => {
    expect(service.validateTicker('a1b2c3d4e5f6')).toBe(false);
    expect(service.validateTicker('0000000000000000000000000000000000000000000000000000000000000000')).toBe(false);
    expect(service.validateTicker('a1b2c3d4e5f6789012345678901234567890')).toBe(false);
  });

  it('should reject invalid formats', () => {
    expect(service.validateTicker('btc-')).toBe(false);
    expect(service.validateTicker('12345678901234567890123456789012')).toBe(false); // 32 chars
    expect(service.validateTicker('')).toBe(false);
  });

  it('should enforce 31 character limit', () => {
    // 31 caractères - valide
    expect(service.validateTicker('ABCDEFGHIJKLMNOPQRSTUVWXYZ12345')).toBe(true);
    
    // 32 caractères - invalide (peut être utilisé pour autre chose)
    expect(service.validateTicker('ABCDEFGHIJKLMNOPQRSTUVWXYZ123456')).toBe(false);
    
    // 33+ caractères - invalide
    expect(service.validateTicker('ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567')).toBe(false);
  });

  it('should handle case insensitive validation', () => {
    expect(service.validateTicker('btc')).toBe(true);
    expect(service.validateTicker('opqt')).toBe(true);
    expect(service.validateTicker('Lol')).toBe(true);
  });
});
