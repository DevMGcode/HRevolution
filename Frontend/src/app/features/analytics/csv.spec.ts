import { toCsv } from './csv';

describe('toCsv', () => {
  it('usa punto y coma y escapa comillas, separadores y saltos de línea', () => {
    const csv = toCsv(['Nombre', 'Nota'], [['Ana "La Jefa"', 'uno;dos'], ['Luis', 'línea\nnueva'], ['Eva', null]]);
    expect(csv.split('\r\n')).toEqual(['Nombre;Nota', '"Ana ""La Jefa""";"uno;dos"', 'Luis;"línea\nnueva"', 'Eva;']);
  });
});
