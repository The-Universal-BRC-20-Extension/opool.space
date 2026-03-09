import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class TickerValidationService {
  private readonly TICKER_REGEX = /^[A-Z0-9]{1,31}$/;
  private readonly HASH_PATTERNS = [/^[a-fA-F0-9]{32,64}$/];
  
  validateTicker(ticker: string): boolean {
    const upper = ticker.toUpperCase();
    return this.TICKER_REGEX.test(upper) && 
           !this.HASH_PATTERNS.some(p => p.test(upper));
  }
}












