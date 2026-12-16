import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { SourcesComponent } from './sources.component';

describe('SourcesComponent bulk ingestion', () => {
  async function createComponent(ingestSourcesBulk: ReturnType<typeof vi.fn>) {
    await TestBed.configureTestingModule({
      imports: [SourcesComponent],
      providers: [
        {
          provide: AdminApiService,
          useValue: {
            sources: () => of({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } }),
            candidates: () =>
              of({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } }),
            ingestSourcesBulk,
          },
        },
        { provide: ActivatedRoute, useValue: { queryParamMap: of({ get: () => null }) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(SourcesComponent);
    fixture.detectChanges();
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = vi.fn();
    }
    return fixture.componentInstance;
  }

  it('uses database-wide all scope without enumerating visible IDs', async () => {
    const ingestSourcesBulk = vi.fn(() =>
      of({
        selection: 'all' as const,
        matched: 2,
        accepted: 1,
        alreadyQueued: 0,
        skipped: 0,
        failed: 0,
        details: [],
        detailsTruncated: false,
      }),
    );
    const component = await createComponent(ingestSourcesBulk);
    component.sources.set([
      {
        id: 'source-1',
        name: 'Source',
        url: 'https://example.test',
      } as never,
    ]);
    component.togglePage(true);
    expect(component.selectionScope()).toBe('all');
    expect(component.selectedIds().size).toBe(0);
    expect(component.pageSelectionState()).toBe('all');
    component.sources.set([{ id: 'source-2' }] as never);
    expect(component.selectionScope()).toBe('all');
    expect(component.isSelected('source-2')).toBe(true);
    component.openIngestion();
    component.ingestSelected();
    expect(ingestSourcesBulk).toHaveBeenCalledWith('all', undefined);
    expect(component.actionResult()).toContain('1 queued');
  });

  it('keeps all visible manual checks in explicit selected scope', async () => {
    const ingestSourcesBulk = vi.fn(() =>
      of({
        selection: 'selected' as const,
        matched: 2,
        accepted: 2,
        alreadyQueued: 0,
        skipped: 0,
        failed: 0,
        details: [],
        detailsTruncated: false,
      }),
    );
    const component = await createComponent(ingestSourcesBulk);
    component.sources.set([{ id: 'source-1' }, { id: 'source-2' }] as never);
    component.toggleSelection('source-1', true);
    component.toggleSelection('source-2', true);
    expect(component.selectionScope()).toBe('selected');
    expect(component.pageSelectionState()).toBe('some');
    component.togglePage(false);
    expect(component.selectionScope()).toBe('none');
    component.toggleSelection('source-1', true);
    component.toggleSelection('source-2', true);
    component.openIngestion();
    component.ingestSelected();
    expect(ingestSourcesBulk).toHaveBeenCalledWith('selected', ['source-1', 'source-2']);
  });
});
