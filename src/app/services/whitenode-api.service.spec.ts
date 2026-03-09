import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { WhiteNodeApiService, WhiteNodeUtxo, WhiteNodeUtxosResponse } from './whitenode-api.service';
import { StateService } from './state.service';

describe('WhiteNodeApiService', () => {
  let service: WhiteNodeApiService;
  let httpTestingController: HttpTestingController;
  let stateService: jasmine.SpyObj<StateService>;

  const mockApiSecretToken = 'test-secret-token-12345';
  const testAddress = 'bc1p4l9vd9fhvmejh05wnjwesjf4r4nuz5fdv2e3fhzgv6xpfyh88ytsyuylnf';

  beforeEach(() => {
    // Créer un mock StateService
    const stateServiceSpy = jasmine.createSpyObj('StateService', [], {
      env: {
        API_SECRET_TOKEN: mockApiSecretToken
      },
      isBrowser: true
    });

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        WhiteNodeApiService,
        { provide: StateService, useValue: stateServiceSpy }
      ]
    });

    service = TestBed.inject(WhiteNodeApiService);
    httpTestingController = TestBed.inject(HttpTestingController);
    stateService = TestBed.inject(StateService) as jasmine.SpyObj<StateService>;
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch UTXOs successfully with correct headers and body', (done) => {
    const mockResponse: WhiteNodeUtxosResponse = {
      success: true,
      data: [
        {
          txid: 'abc123def4567890123456789012345678901234567890123456789012345678',
          vout: 0,
          satoshi: 100000,
          address: testAddress,
          scriptPk: '5120a1b2c3d4e5f6789012345678901234567890123456789012345678901234567890'
        },
        {
          txid: 'def456ghi789012345678901234567890123456789012345678901234567890',
          vout: 1,
          satoshi: 50000,
          address: testAddress,
          scriptPk: '5120f1e2d3c4b5a6978877665544332211009988776655443322110099887766'
        }
      ]
    };

    service.getAddressUtxos$(testAddress).subscribe(response => {
      expect(response).toEqual(mockResponse);
      expect(response.success).toBe(true);
      expect(response.data.length).toBe(2);
      expect(response.data[0].scriptPk).toBeTruthy();
      expect(response.data[0].scriptPk.startsWith('5120')).toBe(true);
      done();
    });

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    
    // Vérifier la méthode HTTP
    expect(req.request.method).toEqual('POST');
    
    // Vérifier les headers
    expect(req.request.headers.get('Content-Type')).toEqual('application/json');
    expect(req.request.headers.get('X-Custom-Secret')).toEqual(mockApiSecretToken);
    
    // Vérifier le body
    expect(req.request.body).toEqual({ address: testAddress });

    req.flush(mockResponse);
  });

  it('should handle API errors correctly', (done) => {
    const mockErrorResponse: WhiteNodeUtxosResponse = {
      success: false,
      data: [],
      error: 'Invalid address format',
      code: 400
    };

    service.getAddressUtxos$('invalid_address').subscribe(
      response => {
        expect(response.success).toBe(false);
        expect(response.error).toBe('Invalid address format');
        expect(response.code).toBe(400);
        done();
      },
      error => {
        fail('should not have failed with an error observable');
      }
    );

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    req.flush(mockErrorResponse);
  });

  it('should handle HTTP errors (network, 500, etc.)', (done) => {
    service.getAddressUtxos$('bc1p4l9vd9fhvmejh05wnjwesjf4r4nuz5fdv2e3fhzgv6xpfyh88ytsyuylnf').subscribe(
      () => {
        fail('should have failed with an error');
      },
      error => {
        expect(error.status).toEqual(500);
        done();
      }
    );

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    req.flush(
      { error: 'Internal server error' },
      { status: 500, statusText: 'Internal Server Error' }
    );
  });

  it('should convert Observable to Promise correctly', async () => {
    const mockResponse: WhiteNodeUtxosResponse = {
      success: true,
      data: [
        {
          txid: 'abc123def4567890123456789012345678901234567890123456789012345678',
          vout: 0,
          satoshi: 100000,
          address: testAddress,
          scriptPk: '5120a1b2c3d4e5f6789012345678901234567890123456789012345678901234567890'
        }
      ]
    };

    const promise = service.getAddressUtxos(testAddress);

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    req.flush(mockResponse);

    const utxos = await promise;

    expect(utxos).toBeDefined();
    expect(utxos.length).toBe(1);
    expect(utxos[0].txid).toBe('abc123def4567890123456789012345678901234567890123456789012345678');
    expect(utxos[0].scriptPk).toBe('5120a1b2c3d4e5f6789012345678901234567890123456789012345678901234567890');
  });

  it('should throw error when API returns success: false', async () => {
    const mockErrorResponse: WhiteNodeUtxosResponse = {
      success: false,
      data: [],
      error: 'Invalid address format',
      code: 400
    };

    const promise = service.getAddressUtxos('invalid_address');

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    req.flush(mockErrorResponse);

    try {
      await promise;
      fail('should have thrown an error');
    } catch (error: any) {
      expect(error.message).toContain('Failed to get UTXOs from whitenode API');
    }
  });

  it('should validate Taproot scriptPk format', (done) => {
    const mockResponse: WhiteNodeUtxosResponse = {
      success: true,
      data: [
        {
          txid: 'abc123def4567890123456789012345678901234567890123456789012345678',
          vout: 0,
          satoshi: 100000,
          address: testAddress,
          scriptPk: '5120a1b2c3d4e5f6789012345678901234567890123456789012345678901234567890' // 68 chars, starts with 5120
        }
      ]
    };

    service.getAddressUtxos$(testAddress).subscribe(response => {
      const utxo = response.data[0];
      
      // Vérifier le format Taproot
      expect(utxo.scriptPk.length).toBe(68);
      expect(utxo.scriptPk.startsWith('5120')).toBe(true);
      expect(/^[0-9a-fA-F]+$/.test(utxo.scriptPk)).toBe(true); // Format hex
      
      done();
    });

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    req.flush(mockResponse);
  });

  it('should validate Segwit v0 scriptPk format', (done) => {
    const segwitAddress = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
    const mockResponse: WhiteNodeUtxosResponse = {
      success: true,
      data: [
        {
          txid: 'abc123def4567890123456789012345678901234567890123456789012345678',
          vout: 0,
          satoshi: 100000,
          address: segwitAddress,
          scriptPk: '0014a1b2c3d4e5f6789012345678901234567890' // 44 chars, starts with 0014
        }
      ]
    };

    service.getAddressUtxos$(segwitAddress).subscribe(response => {
      const utxo = response.data[0];
      
      // Vérifier le format Segwit v0
      expect(utxo.scriptPk.length).toBe(44);
      expect(utxo.scriptPk.startsWith('0014')).toBe(true);
      
      done();
    });

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    req.flush(mockResponse);
  });

  it('should handle empty UTXO list', (done) => {
    const mockResponse: WhiteNodeUtxosResponse = {
      success: true,
      data: []
    };

    service.getAddressUtxos$(testAddress).subscribe(response => {
      expect(response.success).toBe(true);
      expect(response.data.length).toBe(0);
      done();
    });

    const req = httpTestingController.expectOne('https://api.whitenode.co/market/v1/brc20/utxos');
    req.flush(mockResponse);
  });

  it('should warn when API_SECRET_TOKEN is missing', () => {
    const stateServiceWithoutToken = jasmine.createSpyObj('StateService', [], {
      env: {
        API_SECRET_TOKEN: ''
      },
      isBrowser: true
    });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        WhiteNodeApiService,
        { provide: StateService, useValue: stateServiceWithoutToken }
      ]
    });

    spyOn(console, 'warn');
    
    const serviceWithoutToken = TestBed.inject(WhiteNodeApiService);
    
    expect(console.warn).toHaveBeenCalledWith(
      '[WhiteNodeApi] API_SECRET_TOKEN not found in environment. API calls may fail.'
    );
  });
});

