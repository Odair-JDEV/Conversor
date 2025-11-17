// Sistema de Mapeamento de Rede FTTH/GPON
// Complete Fiber Optic Network Mapping System

class FiberNetworkSystem {
    constructor() {
        this.map = null;
        this.currentTool = null;
        this.viewMode = 'normal'; // 'normal' or 'route'
        this.selectedElement = null;
        this.drawingMode = false;
        this.tempMarker = null;
        this.cableStartPoint = null;
        
        // Data storage
        this.data = {
            centrais: [],
            ceos: [],
            derivacoes: [],
            ctos: [],
            ptos: [],
            cabos: [],
            otdrLogs: []
        };
        
        // Fiber colors standard
        this.fiberColors = [
            'azul', 'laranja', 'verde', 'marrom', 'cinza', 
            'branco', 'vermelho', 'preto', 'rosa', 'amarelo', 
            'aqua', 'violeta'
        ];
        
        // Color mapping for visualization
        this.colorMap = {
            'azul': '#0000FF',
            'laranja': '#FF8C00',
            'verde': '#00FF00',
            'marrom': '#8B4513',
            'cinza': '#808080',
            'branco': '#FFFFFF',
            'vermelho': '#FF0000',
            'preto': '#000000',
            'rosa': '#FF69B4',
            'amarelo': '#FFFF00',
            'aqua': '#00FFFF',
            'violeta': '#8B00FF'
        };
        
        this.init();
    }
    
    init() {
        this.initMap();
        this.initEventListeners();
        this.loadFromLocalStorage();
        this.updateUI();
    }
    
    // Initialize Leaflet Map
    initMap() {
        this.map = L.map('map').setView([-23.5505, -46.6333], 13); // São Paulo default
        
        // OpenStreetMap + Esri Satellite
        const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        });
        
        const esriSatellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            attribution: 'Esri, DigitalGlobe, GeoEye, Earthstar Geographics'
        });
        
        const baseMaps = {
            "Satélite": esriSatellite,
            "Mapa": osmLayer
        };
        
        esriSatellite.addTo(this.map);
        L.control.layers(baseMaps).addTo(this.map);
        
        // Map click handler
        this.map.on('click', (e) => this.handleMapClick(e));
    }
    
    // Initialize Event Listeners
    initEventListeners() {
        // Tool buttons
        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tool = e.currentTarget.dataset.tool;
                this.selectTool(tool);
            });
        });
        
        // City search
        document.getElementById('searchBtn').addEventListener('click', () => this.searchCity());
        document.getElementById('citySearch').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.searchCity();
        });
        
        // Filters
        document.getElementById('applyFilter').addEventListener('click', () => this.applyFilters());
        document.getElementById('clearFilter').addEventListener('click', () => this.clearFilters());
        
        // View mode
        document.getElementById('modeNormal').addEventListener('click', () => this.setViewMode('normal'));
        document.getElementById('modeRoute').addEventListener('click', () => this.setViewMode('route'));
        
        // OTDR
        document.getElementById('calculateOTDR').addEventListener('click', () => this.calculateOTDR());
        
        // Project management
        document.getElementById('saveProject').addEventListener('click', () => this.saveProject());
        document.getElementById('loadProject').addEventListener('click', () => this.loadProject());
        
        // Export/Import
        document.getElementById('exportBtn').addEventListener('click', () => this.exportData());
        document.getElementById('importBtn').addEventListener('click', () => this.importData());
        
        // Modal
        document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelModal').addEventListener('click', () => this.closeModal());
        document.getElementById('saveModal').addEventListener('click', () => this.saveModalData());
        
        // Details panel
        document.getElementById('closeDetails').addEventListener('click', () => this.closeDetailsPanel());
    }
    
    // Tool Selection
    selectTool(tool) {
        document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelector(`[data-tool="${tool}"]`).classList.add('active');
        this.currentTool = tool;
        this.drawingMode = true;
        
        if (tool === 'cable') {
            this.showToast('Clique no ponto de origem do cabo', 'info');
        } else {
            this.showToast(`Clique no mapa para adicionar ${this.getToolName(tool)}`, 'info');
        }
    }
    
    getToolName(tool) {
        const names = {
            'central': 'Central Óptica',
            'ceo': 'Caixa de Emenda',
            'deriv': 'CTO Derivação',
            'cto': 'CTO Comum',
            'pto': 'PTO',
            'cable': 'Cabo'
        };
        return names[tool] || tool;
    }
    
    // Map Click Handler
    handleMapClick(e) {
        if (!this.drawingMode || !this.currentTool) return;
        
        const { lat, lng } = e.latlng;
        
        if (this.currentTool === 'cable') {
            this.handleCableDrawing(lat, lng);
        } else {
            this.openElementModal(this.currentTool, { lat, lng });
        }
    }
    
    // Cable Drawing
    handleCableDrawing(lat, lng) {
        if (!this.cableStartPoint) {
            // First click - set start point
            this.cableStartPoint = { lat, lng };
            this.tempMarker = L.circleMarker([lat, lng], {
                radius: 6,
                color: '#00d4ff',
                fillColor: '#00d4ff',
                fillOpacity: 0.8
            }).addTo(this.map);
            this.showToast('Clique no ponto de destino do cabo', 'info');
        } else {
            // Second click - create cable
            const cableEndPoint = { lat, lng };
            this.openCableModal(this.cableStartPoint, cableEndPoint);
            
            // Reset
            if (this.tempMarker) {
                this.map.removeLayer(this.tempMarker);
                this.tempMarker = null;
            }
            this.cableStartPoint = null;
        }
    }
    
    // City Search (Nominatim)
    async searchCity() {
        const cityName = document.getElementById('citySearch').value.trim();
        if (!cityName) {
            this.showToast('Digite o nome de uma cidade', 'warning');
            return;
        }
        
        try {
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cityName)}&limit=1`);
            const data = await response.json();
            
            if (data.length > 0) {
                const { lat, lon } = data[0];
                this.map.setView([parseFloat(lat), parseFloat(lon)], 13);
                this.showToast(`Localização encontrada: ${cityName}`, 'success');
            } else {
                this.showToast('Cidade não encontrada', 'error');
            }
        } catch (error) {
            this.showToast('Erro ao buscar cidade', 'error');
            console.error(error);
        }
    }
    
    // Modal Management
    openElementModal(type, position) {
        const modal = document.getElementById('modal');
        const modalTitle = document.getElementById('modalTitle');
        const modalBody = document.getElementById('modalBody');
        
        modalTitle.textContent = `Adicionar ${this.getToolName(type)}`;
        modalBody.innerHTML = this.getModalForm(type, position);
        
        modal.classList.add('active');
    }
    
    openCableModal(start, end) {
        const modal = document.getElementById('modal');
        const modalTitle = document.getElementById('modalTitle');
        const modalBody = document.getElementById('modalBody');
        
        modalTitle.textContent = 'Adicionar Cabo';
        modalBody.innerHTML = this.getCableForm(start, end);
        
        modal.classList.add('active');
    }
    
    getModalForm(type, position) {
        const baseFields = `
            <input type="hidden" id="elementType" value="${type}">
            <input type="hidden" id="elementLat" value="${position.lat}">
            <input type="hidden" id="elementLng" value="${position.lng}">
            
            <div class="form-group">
                <label>Nome/Identificação</label>
                <input type="text" id="elementName" class="form-control" placeholder="Ex: Central SESI" required>
            </div>
        `;
        
        let specificFields = '';
        
        switch(type) {
            case 'central':
                specificFields = `
                    <div class="form-group">
                        <label>Cidade</label>
                        <input type="text" id="elementCity" class="form-control" placeholder="Ex: São Paulo">
                    </div>
                    <div class="form-group">
                        <label>Número de Placas</label>
                        <input type="number" id="elementPlacas" class="form-control" value="1" min="1">
                    </div>
                    <div class="form-group">
                        <label>PONs por Placa</label>
                        <input type="number" id="elementPONs" class="form-control" value="8" min="1">
                    </div>
                `;
                break;
                
            case 'ceo':
                specificFields = `
                    <div class="form-group">
                        <label>Central Óptica de Origem</label>
                        <select id="elementPOP" class="form-control">
                            <option value="">Selecione...</option>
                            ${this.data.centrais.map(c => `<option value="${c.id}">${c.nome}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Reserva Técnica (metros)</label>
                        <input type="number" id="elementReserva" class="form-control" value="0" min="0">
                    </div>
                `;
                break;
                
            case 'deriv':
                specificFields = `
                    <div class="form-group">
                        <label>Central Óptica</label>
                        <select id="elementPOP" class="form-control">
                            <option value="">Selecione...</option>
                            ${this.data.centrais.map(c => `<option value="${c.id}">${c.nome}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Caixa de Emenda de Origem</label>
                        <select id="elementCEO" class="form-control">
                            <option value="">Selecione...</option>
                            ${this.data.ceos.map(c => `<option value="${c.id}">${c.nome}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Placa</label>
                        <input type="number" id="elementPlaca" class="form-control" placeholder="Ex: 2">
                    </div>
                    <div class="form-group">
                        <label>PON</label>
                        <input type="number" id="elementPON" class="form-control" placeholder="Ex: 3">
                    </div>
                    <div class="form-group">
                        <label>Tipo de Splitter</label>
                        <select id="elementSplitter" class="form-control">
                            <option value="">Nenhum</option>
                            <option value="1x2">1x2</option>
                            <option value="1x4">1x4</option>
                            <option value="1x8">1x8</option>
                            <option value="1x16">1x16</option>
                            <option value="1x24">1x24</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Reserva Técnica (metros)</label>
                        <input type="number" id="elementReserva" class="form-control" value="0" min="0">
                    </div>
                `;
                break;
                
            case 'cto':
                specificFields = `
                    <div class="form-group">
                        <label>CTO Derivação de Origem</label>
                        <select id="elementDeriv" class="form-control">
                            <option value="">Selecione...</option>
                            ${this.data.derivacoes.map(d => `<option value="${d.id}">${d.nome}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Cor Final da Fibra</label>
                        <select id="elementCor" class="form-control">
                            ${this.fiberColors.map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Portas Disponíveis</label>
                        <input type="number" id="elementPortas" class="form-control" value="8" min="1">
                    </div>
                    <div class="form-group">
                        <label>Reserva Técnica (metros)</label>
                        <input type="number" id="elementReserva" class="form-control" value="0" min="0">
                    </div>
                `;
                break;
                
            case 'pto':
                specificFields = `
                    <div class="form-group">
                        <label>CTO Comum de Origem</label>
                        <select id="elementCTO" class="form-control">
                            <option value="">Selecione...</option>
                            ${this.data.ctos.map(c => `<option value="${c.id}">${c.nome}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Estrutura Interna</label>
                        <select id="elementEstrutura" class="form-control">
                            <option value="sim">Sim</option>
                            <option value="nao">Não</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Reserva Técnica (metros)</label>
                        <input type="number" id="elementReserva" class="form-control" value="0" min="0">
                    </div>
                `;
                break;
        }
        
        return baseFields + specificFields + `
            <div class="form-group">
                <label>Observações</label>
                <textarea id="elementObs" class="form-control" rows="3" placeholder="Observações adicionais..."></textarea>
            </div>
        `;
    }
    
    getCableForm(start, end) {
        return `
            <input type="hidden" id="cableStartLat" value="${start.lat}">
            <input type="hidden" id="cableStartLng" value="${start.lng}">
            <input type="hidden" id="cableEndLat" value="${end.lat}">
            <input type="hidden" id="cableEndLng" value="${end.lng}">
            
            <div class="form-group">
                <label>Tipo de Origem</label>
                <select id="cableOriginType" class="form-control">
                    <option value="central">Central Óptica</option>
                    <option value="ceo">Caixa de Emenda</option>
                    <option value="deriv">CTO Derivação</option>
                    <option value="cto">CTO Comum</option>
                </select>
            </div>
            
            <div class="form-group">
                <label>Elemento de Origem</label>
                <select id="cableOriginId" class="form-control">
                    <option value="">Selecione...</option>
                </select>
            </div>
            
            <div class="form-group">
                <label>Tipo de Destino</label>
                <select id="cableDestType" class="form-control">
                    <option value="ceo">Caixa de Emenda</option>
                    <option value="deriv">CTO Derivação</option>
                    <option value="cto">CTO Comum</option>
                    <option value="pto">PTO</option>
                </select>
            </div>
            
            <div class="form-group">
                <label>Elemento de Destino</label>
                <select id="cableDestId" class="form-control">
                    <option value="">Selecione...</option>
                </select>
            </div>
            
            <div class="form-group">
                <label>Cor da Fibra (Entrada)</label>
                <select id="cableColorIn" class="form-control">
                    ${this.fiberColors.map(c => `<option value="${c}">${c}</option>`).join('')}
                </select>
            </div>
            
            <div class="form-group">
                <label>Cor da Fibra (Saída)</label>
                <select id="cableColorOut" class="form-control">
                    ${this.fiberColors.map(c => `<option value="${c}">${c}</option>`).join('')}
                </select>
            </div>
            
            <div class="form-group">
                <label>Observações</label>
                <textarea id="cableObs" class="form-control" rows="2"></textarea>
            </div>
        `;
    }
    
    saveModalData() {
        const elementType = document.getElementById('elementType');
        
        if (elementType) {
            this.saveElement();
        } else {
            this.saveCable();
        }
        
        this.closeModal();
    }
    
    saveElement() {
        const type = document.getElementById('elementType').value;
        const lat = parseFloat(document.getElementById('elementLat').value);
        const lng = parseFloat(document.getElementById('elementLng').value);
        const nome = document.getElementById('elementName').value;
        const obs = document.getElementById('elementObs').value;
        
        const element = {
            id: this.generateId(),
            tipo: type,
            nome,
            lat,
            lng,
            obs,
            createdAt: new Date().toISOString()
        };
        
        // Type-specific fields
        switch(type) {
            case 'central':
                element.cidade = document.getElementById('elementCity').value;
                element.placas = parseInt(document.getElementById('elementPlacas').value);
                element.pons_por_placa = parseInt(document.getElementById('elementPONs').value);
                this.data.centrais.push(element);
                break;
                
            case 'ceo':
                element.pop_id = document.getElementById('elementPOP').value;
                element.reserva_m = parseFloat(document.getElementById('elementReserva').value);
                element.fusoes = [];
                this.data.ceos.push(element);
                break;
                
            case 'deriv':
                element.pop_id = document.getElementById('elementPOP').value;
                element.ceo_id = document.getElementById('elementCEO').value;
                element.placa = parseInt(document.getElementById('elementPlaca').value);
                element.pon = parseInt(document.getElementById('elementPON').value);
                element.splitter = document.getElementById('elementSplitter').value;
                element.reserva_m = parseFloat(document.getElementById('elementReserva').value);
                element.fusoes = [];
                this.data.derivacoes.push(element);
                break;
                
            case 'cto':
                element.deriv_id = document.getElementById('elementDeriv').value;
                element.cor_final = document.getElementById('elementCor').value;
                element.portas = parseInt(document.getElementById('elementPortas').value);
                element.reserva_m = parseFloat(document.getElementById('elementReserva').value);
                this.data.ctos.push(element);
                break;
                
            case 'pto':
                element.cto_id = document.getElementById('elementCTO').value;
                element.estrutura = document.getElementById('elementEstrutura').value;
                element.reserva_m = parseFloat(document.getElementById('elementReserva').value);
                this.data.ptos.push(element);
                break;
        }
        
        this.addMarkerToMap(element);
        this.updateUI();
        this.saveToLocalStorage();
        this.showToast(`${this.getToolName(type)} adicionado com sucesso!`, 'success');
    }
    
    saveCable() {
        const cable = {
            id: this.generateId(),
            tipo: 'cabo',
            start: {
                lat: parseFloat(document.getElementById('cableStartLat').value),
                lng: parseFloat(document.getElementById('cableStartLng').value)
            },
            end: {
                lat: parseFloat(document.getElementById('cableEndLat').value),
                lng: parseFloat(document.getElementById('cableEndLng').value)
            },
            origin_type: document.getElementById('cableOriginType').value,
            origin_id: document.getElementById('cableOriginId').value,
            dest_type: document.getElementById('cableDestType').value,
            dest_id: document.getElementById('cableDestId').value,
            color_in: document.getElementById('cableColorIn').value,
            color_out: document.getElementById('cableColorOut').value,
            obs: document.getElementById('cableObs').value,
            createdAt: new Date().toISOString()
        };
        
        this.data.cabos.push(cable);
        this.addCableToMap(cable);
        this.updateUI();
        this.saveToLocalStorage();
        this.showToast('Cabo adicionado com sucesso!', 'success');
    }
    
    closeModal() {
        document.getElementById('modal').classList.remove('active');
    }
    
    // Add Marker to Map
    addMarkerToMap(element) {
        const iconColors = {
            'central': '#3b82f6',
            'ceo': '#f59e0b',
            'deriv': '#ff8c00',
            'cto': '#10b981',
            'pto': '#00d4ff'
        };
        
        const icon = L.divIcon({
            className: 'custom-marker',
            html: `<div style="background: ${iconColors[element.tipo]}; width: 20px; height: 20px; border-radius: 50%; border: 2px solid white;"></div>`,
            iconSize: [20, 20]
        });
        
        const marker = L.marker([element.lat, element.lng], { icon })
            .addTo(this.map)
            .bindPopup(this.getPopupContent(element))
            .on('click', () => this.showElementDetails(element));
        
        element.marker = marker;
    }
    
    // Add Cable to Map
    addCableToMap(cable) {
        const color = this.viewMode === 'route' ? this.colorMap[cable.color_out] : '#000000';
        
        const polyline = L.polyline(
            [[cable.start.lat, cable.start.lng], [cable.end.lat, cable.end.lng]],
            {
                color: color,
                weight: 3,
                opacity: 0.8
            }
        ).addTo(this.map);
        
        cable.polyline = polyline;
    }
    
    getPopupContent(element) {
        let content = `<strong>${element.nome}</strong><br>`;
        content += `<em>${this.getToolName(element.tipo)}</em><br>`;
        
        if (element.tipo === 'central') {
            content += `Placas: ${element.placas}<br>`;
            content += `PONs/Placa: ${element.pons_por_placa}`;
        } else if (element.tipo === 'deriv' || element.tipo === 'cto') {
            content += `Placa: ${element.placa || 'N/A'}<br>`;
            content += `PON: ${element.pon || 'N/A'}`;
        }
        
        return content;
    }
    
    // View Mode
    setViewMode(mode) {
        this.viewMode = mode;
        
        document.getElementById('modeNormal').classList.toggle('active', mode === 'normal');
        document.getElementById('modeRoute').classList.toggle('active', mode === 'route');
        
        this.updateCableColors();
        this.showToast(`Modo ${mode === 'normal' ? 'Normal' : 'Rota'} ativado`, 'info');
    }
    
    updateCableColors() {
        this.data.cabos.forEach(cable => {
            if (cable.polyline) {
                const color = this.viewMode === 'route' ? this.colorMap[cable.color_out] : '#000000';
                cable.polyline.setStyle({ color });
            }
        });
    }
    
    // Filters
    applyFilters() {
        const popFilter = document.getElementById('filterPOP').value;
        const placaFilter = document.getElementById('filterPlaca').value;
        const ponFilter = document.getElementById('filterPON').value;
        
        // Hide all markers
        [...this.data.centrais, ...this.data.ceos, ...this.data.derivacoes, ...this.data.ctos, ...this.data.ptos].forEach(el => {
            if (el.marker) {
                this.map.removeLayer(el.marker);
            }
        });
        
        // Show filtered markers
        const filtered = this.getFilteredElements(popFilter, placaFilter, ponFilter);
        filtered.forEach(el => {
            if (el.marker) {
                el.marker.addTo(this.map);
            }
        });
        
        this.showToast(`Filtro aplicado: ${filtered.length} elementos`, 'info');
    }
    
    getFilteredElements(popFilter, placaFilter, ponFilter) {
        let elements = [...this.data.centrais, ...this.data.ceos, ...this.data.derivacoes, ...this.data.ctos, ...this.data.ptos];
        
        if (popFilter) {
            elements = elements.filter(el => el.pop_id === popFilter || el.id === popFilter);
        }
        
        if (placaFilter) {
            elements = elements.filter(el => el.placa == placaFilter);
        }
        
        if (ponFilter) {
            elements = elements.filter(el => el.pon == ponFilter);
        }
        
        return elements;
    }
    
    clearFilters() {
        document.getElementById('filterPOP').value = '';
        document.getElementById('filterPlaca').value = '';
        document.getElementById('filterPON').value = '';
        
        // Show all markers
        [...this.data.centrais, ...this.data.ceos, ...this.data.derivacoes, ...this.data.ctos, ...this.data.ptos].forEach(el => {
            if (el.marker) {
                el.marker.addTo(this.map);
            }
        });
        
        this.showToast('Filtros limpos', 'info');
    }
    
    // OTDR Algorithm
    calculateOTDR() {
        const popId = document.getElementById('otdrPOP').value;
        const placa = parseInt(document.getElementById('otdrPlaca').value);
        const pon = parseInt(document.getElementById('otdrPON').value);
        const distance = parseFloat(document.getElementById('otdrDistance').value);
        
        if (!popId || !placa || !pon || !distance) {
            this.showToast('Preencha todos os campos do OTDR', 'warning');
            return;
        }
        
        // Find route from POP to affected elements
        const route = this.buildRoute(popId, placa, pon);
        
        if (route.length === 0) {
            this.showToast('Nenhuma rota encontrada para os parâmetros informados', 'error');
            return;
        }
        
        // Calculate distances along route
        let accumulatedDistance = 0;
        let breakPoint = null;
        
        for (let i = 0; i < route.length - 1; i++) {
            const segment = route[i];
            const nextSegment = route[i + 1];
            
            const segmentDistance = this.calculateDistance(
                segment.lat, segment.lng,
                nextSegment.lat, nextSegment.lng
            );
            
            // Add technical reserve if exists
            const reserve = segment.reserva_m || 0;
            const totalSegmentDistance = segmentDistance + reserve;
            
            if (accumulatedDistance + totalSegmentDistance >= distance) {
                // Break is in this segment
                const remainingDistance = distance - accumulatedDistance;
                const ratio = remainingDistance / segmentDistance;
                
                breakPoint = {
                    lat: segment.lat + (nextSegment.lat - segment.lat) * ratio,
                    lng: segment.lng + (nextSegment.lng - segment.lng) * ratio,
                    distance: distance,
                    segment: i
                };
                break;
            }
            
            accumulatedDistance += totalSegmentDistance;
        }
        
        if (breakPoint) {
            this.showBreakPoint(breakPoint);
            
            // Log OTDR
            this.data.otdrLogs.push({
                id: this.generateId(),
                pop_id: popId,
                placa,
                pon,
                distance,
                breakPoint,
                timestamp: new Date().toISOString()
            });
            
            this.saveToLocalStorage();
            this.showToast(`Rompimento estimado em ${distance}m`, 'success');
        } else {
            this.showToast('Não foi possível localizar o rompimento com a distância informada', 'error');
        }
    }
    
    buildRoute(popId, placa, pon) {
        const route = [];
        
        // Find POP
        const pop = this.data.centrais.find(c => c.id === popId);
        if (pop) route.push(pop);
        
        // Find CEOs connected to this POP
        const ceos = this.data.ceos.filter(c => c.pop_id === popId);
        route.push(...ceos);
        
        // Find Derivações with matching placa/pon
        const derivs = this.data.derivacoes.filter(d => d.pop_id === popId && d.placa === placa && d.pon === pon);
        route.push(...derivs);
        
        // Find CTOs connected to these derivações
        derivs.forEach(deriv => {
            const ctos = this.data.ctos.filter(c => c.deriv_id === deriv.id);
            route.push(...ctos);
        });
        
        return route;
    }
    
    calculateDistance(lat1, lng1, lat2, lng2) {
        const R = 6371e3; // Earth radius in meters
        const φ1 = lat1 * Math.PI / 180;
        const φ2 = lat2 * Math.PI / 180;
        const Δφ = (lat2 - lat1) * Math.PI / 180;
        const Δλ = (lng2 - lng1) * Math.PI / 180;
        
        const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
                  Math.cos(φ1) * Math.cos(φ2) *
                  Math.sin(Δλ/2) * Math.sin(Δλ/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        
        return R * c;
    }
    
    showBreakPoint(breakPoint) {
        const icon = L.divIcon({
            className: 'custom-marker marker-break',
            html: '<div style="background: #ef4444; width: 24px; height: 24px; border-radius: 50%; border: 3px solid white; animation: pulse 1s infinite;"></div>',
            iconSize: [24, 24]
        });
        
        const marker = L.marker([breakPoint.lat, breakPoint.lng], { icon })
            .addTo(this.map)
            .bindPopup(`<strong>⚠️ Rompimento Estimado</strong><br>Distância: ${breakPoint.distance}m<br>Margem de erro: ±3m`)
            .openPopup();
        
        this.map.setView([breakPoint.lat, breakPoint.lng], 16);
    }
    
    // Details Panel
    showElementDetails(element) {
        const panel = document.getElementById('detailsPanel');
        const title = document.getElementById('detailsTitle');
        const content = document.getElementById('detailsContent');
        
        title.textContent = element.nome;
        content.innerHTML = this.getDetailedContent(element);
        
        panel.classList.add('active');
        this.selectedElement = element;
    }
    
    getDetailedContent(element) {
        let html = `
            <div class="detail-row">
                <span class="detail-label">Tipo:</span>
                <span class="detail-value">${this.getToolName(element.tipo)}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Coordenadas:</span>
                <span class="detail-value">${element.lat.toFixed(6)}, ${element.lng.toFixed(6)}</span>
            </div>
        `;
        
        if (element.tipo === 'central') {
            html += `
                <div class="detail-row">
                    <span class="detail-label">Cidade:</span>
                    <span class="detail-value">${element.cidade || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Placas:</span>
                    <span class="detail-value">${element.placas}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">PONs/Placa:</span>
                    <span class="detail-value">${element.pons_por_placa}</span>
                </div>
            `;
        }
        
        if (element.reserva_m) {
            html += `
                <div class="detail-row">
                    <span class="detail-label">Reserva Técnica:</span>
                    <span class="detail-value">${element.reserva_m}m</span>
                </div>
            `;
        }
        
        if (element.placa) {
            html += `
                <div class="detail-row">
                    <span class="detail-label">Placa:</span>
                    <span class="detail-value">${element.placa}</span>
                </div>
            `;
        }
        
        if (element.pon) {
            html += `
                <div class="detail-row">
                    <span class="detail-label">PON:</span>
                    <span class="detail-value">${element.pon}</span>
                </div>
            `;
        }
        
        if (element.splitter) {
            html += `
                <div class="detail-row">
                    <span class="detail-label">Splitter:</span>
                    <span class="detail-value">${element.splitter}</span>
                </div>
            `;
        }
        
        if (element.obs) {
            html += `
                <div class="detail-row">
                    <span class="detail-label">Observações:</span>
                    <span class="detail-value">${element.obs}</span>
                </div>
            `;
        }
        
        return html;
    }
    
    closeDetailsPanel() {
        document.getElementById('detailsPanel').classList.remove('active');
    }
    
    // Update UI
    updateUI() {
        this.updateFilterSelects();
        this.updateElementsList();
    }
    
    updateFilterSelects() {
        const popSelect = document.getElementById('filterPOP');
        const otdrPopSelect = document.getElementById('otdrPOP');
        
        const popOptions = this.data.centrais.map(c => 
            `<option value="${c.id}">${c.nome}</option>`
        ).join('');
        
        popSelect.innerHTML = '<option value="">Todas</option>' + popOptions;
        otdrPopSelect.innerHTML = '<option value="">Selecione...</option>' + popOptions;
    }
    
    updateElementsList() {
        const list = document.getElementById('elementsList');
        const allElements = [
            ...this.data.centrais,
            ...this.data.ceos,
            ...this.data.derivacoes,
            ...this.data.ctos,
            ...this.data.ptos
        ];
        
        if (allElements.length === 0) {
            list.innerHTML = '<p class="text-muted text-center">Nenhum elemento cadastrado</p>';
            return;
        }
        
        list.innerHTML = allElements.map(el => `
            <div class="element-item" onclick="system.focusElement('${el.id}')">
                <div class="element-item-header">
                    <span class="element-item-title">${el.nome}</span>
                    <span class="element-item-type">${this.getToolName(el.tipo)}</span>
                </div>
            </div>
        `).join('');
    }
    
    focusElement(id) {
        const element = [
            ...this.data.centrais,
            ...this.data.ceos,
            ...this.data.derivacoes,
            ...this.data.ctos,
            ...this.data.ptos
        ].find(el => el.id === id);
        
        if (element && element.marker) {
            this.map.setView([element.lat, element.lng], 16);
            element.marker.openPopup();
            this.showElementDetails(element);
        }
    }
    
    // Project Management
    saveProject() {
        this.saveToLocalStorage();
        this.showToast('Projeto salvo com sucesso!', 'success');
    }
    
    loadProject() {
        this.loadFromLocalStorage();
        this.showToast('Projeto carregado!', 'success');
    }
    
    saveToLocalStorage() {
        localStorage.setItem('fiberNetworkData', JSON.stringify(this.data));
    }
    
    loadFromLocalStorage() {
        const saved = localStorage.getItem('fiberNetworkData');
        if (saved) {
            this.data = JSON.parse(saved);
            this.renderAllElements();
            this.updateUI();
        }
    }
    
    renderAllElements() {
        // Clear existing markers
        this.map.eachLayer(layer => {
            if (layer instanceof L.Marker || layer instanceof L.Polyline) {
                this.map.removeLayer(layer);
            }
        });
        
        // Render all elements
        [...this.data.centrais, ...this.data.ceos, ...this.data.derivacoes, ...this.data.ctos, ...this.data.ptos].forEach(el => {
            this.addMarkerToMap(el);
        });
        
        this.data.cabos.forEach(cable => {
            this.addCableToMap(cable);
        });
    }
    
    // Export/Import
    exportData() {
        const dataStr = JSON.stringify(this.data, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `fiber-network-${Date.now()}.json`;
        link.click();
        
        this.showToast('Dados exportados com sucesso!', 'success');
    }
    
    importData() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/json';
        input.onchange = (e) => {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    this.data = JSON.parse(event.target.result);
                    this.renderAllElements();
                    this.updateUI();
                    this.saveToLocalStorage();
                    this.showToast('Dados importados com sucesso!', 'success');
                } catch (error) {
                    this.showToast('Erro ao importar dados', 'error');
                }
            };
            reader.readAsText(file);
        };
        input.click();
    }
    
    // Utilities
    generateId() {
        return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }
    
    showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }
}

// Initialize system when DOM is ready
let system;
document.addEventListener('DOMContentLoaded', () => {
    system = new FiberNetworkSystem();
});
