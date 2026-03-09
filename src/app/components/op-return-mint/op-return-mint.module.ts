import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { FontAwesomeModule, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import {
  faPen,
  faWallet,
  faCheckCircle,
  faFileAlt,
  faGem,
  faPaperPlane,
  faInfoCircle,
  faExclamationTriangle,
  faExternalLinkAlt
} from '@fortawesome/free-solid-svg-icons';
import { OpReturnMintComponent } from './op-return-mint.component';

const routes: Routes = [
  {
    path: '',
    component: OpReturnMintComponent
  }
];

@NgModule({
  declarations: [
    OpReturnMintComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule.forChild(routes),
    FontAwesomeModule
  ]
})
export class OpReturnMintModule {
  constructor(library: FaIconLibrary) {
    library.addIcons(
      faPen,
      faWallet,
      faCheckCircle,
      faFileAlt,
      faGem,
      faPaperPlane,
      faInfoCircle,
      faExclamationTriangle,
      faExternalLinkAlt
    );
  }
}

