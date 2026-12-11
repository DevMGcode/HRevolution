import { signal } from '@angular/core';

/**
 * Persona cuya tarjeta debe "transformarse" en su perfil (y viceversa) durante
 * la transición de vista. Solo un elemento por pantalla puede llevar cada
 * view-transition-name, así que se marca únicamente el que se tocó.
 */
export const morphTarget = signal<string | null>(null);
