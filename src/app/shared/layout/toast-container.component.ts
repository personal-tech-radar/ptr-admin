import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  DOCUMENT,
  inject,
  viewChild,
} from '@angular/core';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  templateUrl: './toast-container.component.html',
  styleUrl: './toast-container.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastContainerComponent implements AfterViewInit {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly container = viewChild<ElementRef<HTMLElement>>('toastContainer');
  readonly toasts = inject(ToastService);

  ngAfterViewInit() {
    if (typeof MutationObserver === 'undefined') return;
    const container = this.container()?.nativeElement;
    if (!container) return;

    const relocate = () => {
      const host = this.host.nativeElement as HTMLElement;
      const activeDialogs = this.document.querySelectorAll<HTMLDialogElement>(
        'dialog.modal-centered[open]',
      );
      const activeDialog = activeDialogs.item(activeDialogs.length - 1);
      const parent = activeDialog ?? host;
      if (container && container.parentElement !== parent) {
        parent.append(container);
      }
    };

    relocate();
    const observer = new MutationObserver((mutations) => {
      if (
        mutations.some((mutation) => {
          if (mutation.type === 'attributes') {
            return (mutation.target as Element).matches('dialog.modal-centered');
          }
          return [...mutation.addedNodes, ...mutation.removedNodes].some(
            (node) =>
              node instanceof Element && (node.matches('dialog') || !!node.querySelector('dialog')),
          );
        })
      ) {
        relocate();
      }
    });
    observer.observe(this.document.body, {
      subtree: true,
      attributes: true,
      childList: true,
      attributeFilter: ['open'],
    });
    this.destroyRef.onDestroy(() => observer.disconnect());
  }
}
