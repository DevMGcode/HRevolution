import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { ToastService } from './shared/ui/toast.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('se crea', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('muestra los avisos con su acción', async () => {
    const fixture = TestBed.createComponent(App);
    TestBed.inject(ToastService).show('Documento publicado', 'success', { label: 'Deshacer', run: () => {} });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.toast')?.textContent).toContain('Documento publicado');
    expect(el.querySelector('.toast button')?.textContent).toContain('Deshacer');
  });
});
