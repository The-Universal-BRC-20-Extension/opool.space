import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Routes, RouterModule } from '@angular/router';
import { SharedModule } from '@app/shared/shared.module';
import { NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
// OpReturnFeedComponent et OpReturnCardComponent sont déclarés dans SharedModule
import { OpReturnDetailComponent } from './op-return-detail/op-return-detail.component';

const routes: Routes = [
  {
    path: ':id',
    component: OpReturnDetailComponent,
  },
];

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    RouterModule.forChild(routes),
    SharedModule,
    NgbPaginationModule,
  ],
  declarations: [
    // OpReturnFeedComponent et OpReturnCardComponent sont déclarés dans SharedModule
    OpReturnDetailComponent,
  ],
  exports: [
    OpReturnDetailComponent,
  ],
})
export class OpReturnModule {
  constructor() {
  }
}

