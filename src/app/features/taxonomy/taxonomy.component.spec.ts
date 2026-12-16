import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { TaxonomyComponent } from './taxonomy.component';

describe('TaxonomyComponent bulk discovery', () => {
  async function createComponent(discoverSourcesBulk: ReturnType<typeof vi.fn>) {
    await TestBed.configureTestingModule({
      imports: [TaxonomyComponent],
      providers: [
        {
          provide: AdminApiService,
          useValue: {
            taxonomy: () => of({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } }),
            sourceCoverage: () =>
              of({ data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 1 } }),
            discoverSourcesBulk,
          },
        },
        { provide: ActivatedRoute, useValue: { queryParamMap: of({ get: () => null }) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(TaxonomyComponent);
    fixture.detectChanges();
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = vi.fn();
    }
    return fixture.componentInstance;
  }

  it('uses database-wide all scope without enumerating visible IDs', async () => {
    const discoverSourcesBulk = vi.fn(() =>
      of({
        selection: 'all' as const,
        matched: 3,
        accepted: 1,
        alreadyQueued: 0,
        skipped: 1,
        failed: 0,
        details: [],
        detailsTruncated: false,
      }),
    );
    const component = await createComponent(discoverSourcesBulk);
    component.taxonomy.set([
      {
        id: 'topic-1',
        kind: 'technology',
        name: 'Angular',
        aliases: [],
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'topic-2',
        kind: 'interest',
        name: 'Testing',
        aliases: [],
        createdAt: '',
        updatedAt: '',
      },
    ]);
    component.togglePage(true);
    expect(component.selectionScope()).toBe('all');
    expect(component.selectedIds().size).toBe(0);
    expect(component.pageSelectionState()).toBe('all');
    component.taxonomy.set([{ id: 'topic-3', kind: 'technology', name: 'RxJS' }] as never);
    expect(component.selectionScope()).toBe('all');
    expect(component.isSelected('topic-3')).toBe(true);
    component.openDiscovery();
    component.discoverSelected();
    expect(discoverSourcesBulk).toHaveBeenCalledWith('all', undefined);
    expect(component.actionResult()).toContain('queued');
  });

  it('keeps all visible manual checks in explicit selected scope', async () => {
    const discoverSourcesBulk = vi.fn(() =>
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
    const component = await createComponent(discoverSourcesBulk);
    component.taxonomy.set([
      {
        id: 'topic-1',
        kind: 'technology',
        name: 'Angular',
        aliases: [],
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'topic-2',
        kind: 'interest',
        name: 'Testing',
        aliases: [],
        createdAt: '',
        updatedAt: '',
      },
    ]);
    component.toggleSelection('topic-1', true);
    component.toggleSelection('topic-2', true);
    expect(component.selectionScope()).toBe('selected');
    expect(component.pageSelectionState()).toBe('some');
    component.togglePage(false);
    expect(component.selectionScope()).toBe('none');
    component.toggleSelection('topic-1', true);
    component.toggleSelection('topic-2', true);
    component.openDiscovery();
    component.discoverSelected();
    expect(discoverSourcesBulk).toHaveBeenCalledWith('selected', ['topic-1', 'topic-2']);
  });
});
