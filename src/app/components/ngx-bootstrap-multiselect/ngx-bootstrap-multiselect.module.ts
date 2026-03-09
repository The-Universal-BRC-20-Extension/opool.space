import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { NgxDropdownMultiselectComponent } from './ngx-bootstrap-multiselect.component';
import { MultiSelectSearchFilter } from './search-filter.pipe';
import { AutofocusDirective } from './autofocus.directive';
import { OffClickDirective } from './off-click.directive';

@NgModule({
  declarations: [
    NgxDropdownMultiselectComponent,
    MultiSelectSearchFilter,
    AutofocusDirective,
    OffClickDirective,
  ],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
  ],
  exports: [
    NgxDropdownMultiselectComponent,
  ],
})
export class NgxBootstrapMultiselectModule { }

