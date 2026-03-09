import { Component, Input, Output, EventEmitter, OnInit, AfterViewInit, ViewChild, ElementRef, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-op-return-search-bar',
    templateUrl: './op-return-search-bar.component.html',
    styleUrls: ['./op-return-search-bar.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class OpReturnSearchBarComponent implements OnInit, AfterViewInit {
  @Input() initialSearch: string | null = null;
  @Output() search = new EventEmitter<string>();
  @ViewChild('searchInput', { static: false }) searchInput!: ElementRef<HTMLInputElement>;

  searchTerm: string = '';

  ngOnInit(): void {
    if (this.initialSearch) {
      this.searchTerm = this.initialSearch;
    }
  }

  ngAfterViewInit(): void {
    // Auto-focus on OP_RETURN search bar
    if (this.searchInput && this.searchInput.nativeElement) {
      setTimeout(() => {
        this.searchInput.nativeElement.focus();
      }, 100);
    }
  }

  onSearchSubmit(): void {
    const term = this.searchTerm.trim();
    if (term) {
      this.search.emit(term);
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.onSearchSubmit();
    }
  }

  onSearchIconClick(): void {
    this.onSearchSubmit();
  }

  onFocus(event: FocusEvent): void {
    const target = event.target as HTMLInputElement;
    if (target) {
      target.select();
    }
  }
}

