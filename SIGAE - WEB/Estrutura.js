class NoHash {
  constructor(chave, valor, proximo = null) {
    this.chave = chave;
    this.valor = valor;
    this.proximo = proximo;
  }
}

class TabelaHash {
  constructor(capacidadeInicial = 16) {
    this.tabela = new Array(Math.max(4, capacidadeInicial)).fill(null);
    this.tamanho = 0;
    this.fatorCargaMaximo = 0.75;
  }

  _hash(chave) {
    const str = String(chave);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % this.tabela.length;
  }

  inserir(chave, valor) {
    if ((this.tamanho + 1) / this.tabela.length > this.fatorCargaMaximo) {
      this._redimensionar();
    }
    const idx = this._hash(chave);
    let atual = this.tabela[idx];
    while (atual) {
      if (atual.chave === chave) {
        atual.valor = valor;
        return false;
      }
      atual = atual.proximo;
    }
    this.tabela[idx] = new NoHash(chave, valor, this.tabela[idx]);
    this.tamanho++;
    return true;
  }

  buscar(chave) {
    const idx = this._hash(chave);
    let atual = this.tabela[idx];
    while (atual) {
      if (atual.chave === chave) {
        return atual.valor;
      }
      atual = atual.proximo;
    }
    return null;
  }

  remover(chave) {
    const idx = this._hash(chave);
    let atual = this.tabela[idx];
    let anterior = null;
    while (atual) {
      if (atual.chave === chave) {
        if (!anterior) {
          this.tabela[idx] = atual.proximo;
        } else {
          anterior.proximo = atual.proximo;
        }
        this.tamanho--;
        return true;
      }
      anterior = atual;
      atual = atual.proximo;
    }
    return false;
  }

  listarValores() {
    const lista = [];
    for (let i = 0; i < this.tabela.length; i++) {
      let atual = this.tabela[i];
      while (atual) {
        lista.push(atual.valor);
        atual = atual.proximo;
      }
    }
    return lista;
  }

  _redimensionar() {
    const antiga = this.tabela;
    this.tabela = new Array(antiga.length * 2).fill(null);
    this.tamanho = 0;
    for (let i = 0; i < antiga.length; i++) {
      let atual = antiga[i];
      while (atual) {
        this.inserir(atual.chave, atual.valor);
        atual = atual.proximo;
      }
    }
  }
}

class NoListaChegada {
  constructor(paciente) {
    this.paciente = paciente;
    this.anterior = null;
    this.proximo = null;
  }
}

class ListaChegada {
  constructor() {
    this.cabeca = null;
    this.cauda = null;
    this.tamanho = 0;
  }

  adicionarAoFinal(paciente) {
    const novo = new NoListaChegada(paciente);
    paciente.noChegada = novo;
    if (!this.cauda) {
      this.cabeca = this.cauda = novo;
    } else {
      this.cauda.proximo = novo;
      novo.anterior = this.cauda;
      this.cauda = novo;
    }
    this.tamanho++;
    return novo;
  }

  listarEmOrdem() {
    const resultado = [];
    let atual = this.cabeca;
    while (atual) {
      resultado.push(atual.paciente);
      atual = atual.proximo;
    }
    return resultado;
  }
}

class MinHeapIndexado {
  constructor(comparador, campoPosicao) {
    this.heap = [];
    this.comparador = comparador;
    this.campoPosicao = campoPosicao;
  }

  get tamanho() {
    return this.heap.length;
  }

  estaVazio() {
    return this.heap.length === 0;
  }

  espiarTopo() {
    return this.estaVazio() ? null : this.heap[0];
  }

  contem(item) {
    if (!item) return false;
    const pos = item[this.campoPosicao];
    return pos >= 0 && pos < this.heap.length && this.heap[pos] === item;
  }

  inserir(item) {
    if (!item || this.contem(item)) return false;
    item[this.campoPosicao] = this.heap.length;
    this.heap.push(item);
    this._siftUp(item[this.campoPosicao]);
    return true;
  }

  extrairMin() {
    if (this.estaVazio()) return null;
    const topo = this.heap[0];
    this._removerNaPosicao(0);
    return topo;
  }

  remover(item) {
    if (!this.contem(item)) return false;
    this._removerNaPosicao(item[this.campoPosicao]);
    return true;
  }

  atualizar(item) {
    if (!this.contem(item)) return;
    const pos = item[this.campoPosicao];
    this._siftUp(pos);
    this._siftDown(item[this.campoPosicao]);
  }

  _removerNaPosicao(idx) {
    const removido = this.heap[idx];
    const ultimo = this.heap.pop();
    removido[this.campoPosicao] = -1;

    if (idx < this.heap.length) {
      this.heap[idx] = ultimo;
      ultimo[this.campoPosicao] = idx;
      this._siftUp(idx);
      this._siftDown(this.heap[idx] ? this.heap[idx][this.campoPosicao] : idx);
    }
  }

  _siftUp(idx) {
    while (idx > 0) {
      const pai = Math.floor((idx - 1) / 2);
      if (this.comparador(this.heap[idx], this.heap[pai]) < 0) {
        this._trocar(idx, pai);
        idx = pai;
      } else {
        break;
      }
    }
  }

  _siftDown(idx) {
    const n = this.heap.length;
    while (true) {
      const esq = 2 * idx + 1;
      const dir = 2 * idx + 2;
      let menor = idx;

      if (esq < n && this.comparador(this.heap[esq], this.heap[menor]) < 0) {
        menor = esq;
      }
      if (dir < n && this.comparador(this.heap[dir], this.heap[menor]) < 0) {
        menor = dir;
      }
      if (menor !== idx) {
        this._trocar(idx, menor);
        idx = menor;
      } else {
        break;
      }
    }
  }

  _trocar(i, j) {
    const temp = this.heap[i];
    this.heap[i] = this.heap[j];
    this.heap[j] = temp;

    this.heap[i][this.campoPosicao] = i;
    this.heap[j][this.campoPosicao] = j;
  }
}