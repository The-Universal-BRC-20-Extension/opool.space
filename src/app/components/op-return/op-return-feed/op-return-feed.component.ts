import { Component, OnInit, OnDestroy, AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject, combineLatest } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, startWith, catchError, map } from 'rxjs/operators';
import { OpReturnApiService } from '@app/services/op-return-api.service';
import { OpReturnMessage, OpReturnMessagesResponse } from '@interfaces/op-return.interface';
import { of } from 'rxjs';

@Component({
    selector: 'app-op-return-feed',
    templateUrl: './op-return-feed.component.html',
    styleUrls: ['./op-return-feed.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class OpReturnFeedComponent implements OnInit, AfterViewInit, OnDestroy {
  isLoading = false;
  error: string | null = null;

  // Search
  searchTerm = '';
  searchSubject = new Subject<string>();

  // Sort
  sort: 'oldest' | 'newest' = 'newest';
  private sortSubject = new Subject<'oldest' | 'newest'>();

  // Pagination with progressive loading
  pageSize = 20;
  initialPagesToLoad = 10; // Load 10 pages initially (200 results)
  pagesToLoad = 10; // Load 10 pages per "Load more" click
  loadedPages = 0; // Number of pages currently loaded
  totalMessages = 0;
  allMessages: OpReturnMessage[] = []; // Accumulator for all loaded messages
  isLoadingMore = false; // Loading state for additional pages

  // DDoS Protection: Scroll detection
  @ViewChild('sentinel', { static: false }) sentinel: ElementRef;
  hasScrolledToEnd = false; // User must scroll to end before loading more
  private sentinelObserver: IntersectionObserver | null = null;

  constructor(
    private opReturnApiService: OpReturnApiService,
    private cd: ChangeDetectorRef,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    // Listen to query params for search term
    this.route.queryParams.pipe(
      map(params => params['search'] || ''),
      distinctUntilChanged()
    ).subscribe(searchTerm => {
      if (searchTerm) {
        this.searchTerm = searchTerm;
        this.searchSubject.next(searchTerm);
      }
    });

    // Setup search with debounce (augmenté à 500ms pour réduire les requêtes)
    const search$ = this.searchSubject.pipe(
      debounceTime(500), // Augmenté de 300ms à 500ms pour réduire les requêtes
      distinctUntilChanged(),
      startWith(this.searchTerm || '')
    );

    // Setup sort with initial value
    const sort$ = this.sortSubject.pipe(startWith(this.sort));
    
    // Combine search and sort changes
    combineLatest([search$, sort$]).pipe(
      switchMap(([search, sort]) => {
        // Only load if there's a search term
        if (!search || search.trim().length === 0) {
          this.allMessages = [];
          this.loadedPages = 0;
          this.totalMessages = 0;
          this.cd.markForCheck();
          return of({
            messages: [],
            total: 0,
            limit: this.pageSize,
            offset: 0,
            sort: sort
          } as OpReturnMessagesResponse);
        }

        // Reset state for new search/sort
        this.allMessages = [];
        this.loadedPages = 0;
        this.isLoading = true;
        this.error = null;
        this.cd.markForCheck();

        // Load initial 10 pages (200 results)
        const initialLimit = this.initialPagesToLoad * this.pageSize;
        return this.opReturnApiService.getMessages$(
          initialLimit,
          0,
          sort,
          search || undefined
        ).pipe(
          catchError((err) => {
            this.error = err.message || 'Failed to load messages';
            this.isLoading = false;
            this.allMessages = [];
            this.loadedPages = 0;
            this.cd.markForCheck();
            return of({
              messages: [],
              total: 0,
              limit: this.pageSize,
              offset: 0,
              sort: sort
            } as OpReturnMessagesResponse);
          })
        );
      })
    ).subscribe((response) => {
      this.allMessages = response.messages;
      this.loadedPages = this.initialPagesToLoad;
      this.totalMessages = response.total;
      this.isLoading = false;
      // Reset scroll detection for new search/sort
      this.hasScrolledToEnd = false;
      this.cd.markForCheck();
      // Setup scroll detection after view update
      setTimeout(() => this.setupScrollDetection(), 100);
    });

    // Trigger initial load if search term exists
    if (this.searchTerm) {
      this.searchSubject.next(this.searchTerm);
    }
    this.sortSubject.next(this.sort);
  }
  
  onSearchChange(value: string): void {
    this.searchTerm = value;
    this.searchSubject.next(value);
    // Reset will be handled by combineLatest subscription
  }

  onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      this.onSearchChange(input.value);
    }
  }

  onSortChange(sort: 'oldest' | 'newest'): void {
    this.sort = sort;
    this.sortSubject.next(sort);
    // Reset will be handled by combineLatest subscription
  }

  onSortChangeEvent(event: Event): void {
    const select = event.target as HTMLSelectElement;
    if (select) {
      this.onSortChange(select.value as 'oldest' | 'newest');
    }
  }

  loadMorePages(): void {
    if (!this.searchTerm || this.searchTerm.trim().length === 0) {
      return;
    }

    // DDoS Protection: Require scroll before loading more
    if (!this.hasScrolledToEnd) {
      return;
    }

    if (this.isLoadingMore || this.hasLoadedAll()) {
      return;
    }

    this.isLoadingMore = true;
    this.error = null;
    this.cd.markForCheck();

    const nextOffset = this.loadedPages * this.pageSize;
    const nextLimit = this.pagesToLoad * this.pageSize;

    this.opReturnApiService.getMessages$(
      nextLimit,
      nextOffset,
      this.sort,
      this.searchTerm || undefined
    ).pipe(
      catchError((err) => {
        this.error = err.message || 'Failed to load more messages';
        this.isLoadingMore = false;
        this.cd.markForCheck();
        return of({
          messages: [],
          total: this.totalMessages,
          limit: nextLimit,
          offset: nextOffset,
          sort: this.sort
        } as OpReturnMessagesResponse);
      })
    ).subscribe((response) => {
      // Append new messages to existing ones
      this.allMessages = [...this.allMessages, ...response.messages];
      this.loadedPages += this.pagesToLoad;
      this.isLoadingMore = false;
      // Reset scroll detection - user must scroll again for next batch
      this.hasScrolledToEnd = false;
      this.cd.markForCheck();
      // Re-setup scroll detection after new content is loaded
      setTimeout(() => this.setupScrollDetection(), 100);
    });
  }

  hasLoadedAll(): boolean {
    return this.allMessages.length >= this.totalMessages;
  }

  getLoadedCount(): number {
    return this.allMessages.length;
  }

  trackByOpReturnNumber(index: number, message: OpReturnMessage): number {
    return message.op_return_number;
  }

  ngAfterViewInit(): void {
    // Setup scroll detection after initial view init
    setTimeout(() => this.setupScrollDetection(), 100);
  }

  ngOnDestroy(): void {
    // Cleanup Intersection Observer
    if (this.sentinelObserver) {
      this.sentinelObserver.disconnect();
      this.sentinelObserver = null;
    }
  }

  /**
   * Setup Intersection Observer to detect when user scrolls to the end
   * This enforces DDoS protection by requiring user interaction before loading more
   */
  private setupScrollDetection(): void {
    // Cleanup existing observer
    if (this.sentinelObserver) {
      this.sentinelObserver.disconnect();
      this.sentinelObserver = null;
    }

    // Don't setup if no messages or all loaded
    if (!this.sentinel || this.allMessages.length === 0 || this.hasLoadedAll()) {
      return;
    }

    // If less than 200 results, no need to scroll (but this case is handled by hasLoadedAll)
    // For initial 200 results, require scroll
    if (this.allMessages.length < this.initialPagesToLoad * this.pageSize) {
      // Less than 200 results - no need for scroll protection
      this.hasScrolledToEnd = true;
      this.cd.markForCheck();
      return;
    }

    // Create Intersection Observer
    const options: IntersectionObserverInit = {
      root: null, // Use viewport as root
      rootMargin: '100px', // Trigger 100px before element is visible (better UX)
      threshold: 0.1 // Trigger when 10% of element is visible
    };

    this.sentinelObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          // User has scrolled to the end
          this.hasScrolledToEnd = true;
          this.cd.markForCheck();
        }
      });
    }, options);

    // Start observing the sentinel element
    if (this.sentinel.nativeElement) {
      this.sentinelObserver.observe(this.sentinel.nativeElement);
    }
  }
}


