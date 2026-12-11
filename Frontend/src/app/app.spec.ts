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

  it('muestra los avisos (MatSnackBar) y ejecuta su acción', async () => {
    const fixture = TestBed.createComponent(App);
    let undone = false;
    TestBed.inject(ToastService).show('Documento publicado', 'success', { label: 'Deshacer', run: () => (undone = true) });
    await fixture.whenStable();
    const snack = document.querySelector('.hr-snack');
    expect(snack?.textContent).toContain('Documento publicado');
    (snack?.querySelector('button') as HTMLButtonElement).click();
    expect(undone).toBe(true);
  });
});
