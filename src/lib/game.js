import {Howl} from 'howler';

export let Game = {};
Game.currentItem = '';
Game.currentFirstXItems = [];
Game.arr = [];
Game.arrCopy = [];
Game.elGame = '';


function computeSquare(x, y, n){
    var ratio = x / y;
    var ncols_float = Math.sqrt(n * ratio);
    var nrows_float = n / ncols_float;

    // Find best option filling the whole height
    var nrows1 = Math.ceil(nrows_float);
    var ncols1 = Math.ceil(n / nrows1);
    while (nrows1 * ratio < ncols1) {
        nrows1++;
        ncols1 = Math.ceil(n / nrows1);
    }
    var cell_size1 = y / nrows1;

    // Find best option filling the whole width
    var ncols2 = Math.ceil(ncols_float);
    var nrows2 = Math.ceil(n / ncols2);
    while (ncols2 < nrows2 * ratio) {
        ncols2++;
        nrows2 = Math.ceil(n / ncols2);
    }
    var cell_size2 = x / ncols2;

    // Find the best values
    var nrows, ncols, cell_size;
    if (cell_size1 < cell_size2) {
        nrows = nrows2;
        ncols = ncols2;
        cell_size = cell_size2;
    } else {
        nrows = nrows1;
        ncols = ncols1;
        cell_size = cell_size1;
    }
    return cell_size;
}

function getOffset(el) {
    const rect = el.getBoundingClientRect();
    return {
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY
    };
}

Array.prototype.shuffle = function () {
    var i = this.length, j, temp;
    if (i == 0) return this;
    while (--i) {
        j = Math.floor(Math.random() * (i + 1));
        temp = this[i];
        this[i] = this[j];
        this[j] = temp;
    }
    return this;
}

let sounds = null;
let state = {
    firstImage: null,
    secondImage: null,
    closeCardsTimeout: null
};
let elDescription = null;
let arr = [];

Game.setElDescription = (val) => {
    elDescription = val;
}

Game.refresh = (elGame) => {
    //let cards = elGame.getElementsByTagName("div");
    arr.shuffle();
    elGame.innerHTML = '';
    arr.forEach(
        (el) => {
            el.firstChild.style.display = 'none';
            el.active = true;
            elGame.appendChild(el);
        }
    )
    

}

Game.matchCard = (e) => {
    let card = e.target;

    if(e.target.tagName == 'IMG'){
        console.log("Parent: ", e.target.parentNode)
        card = e.target.parentNode;
    }
    if(!card.getAttribute('key')){
        return;
    }
    let cardKey = card.getAttribute('key');

    console.log('Image key clicked: ', cardKey);
    if(cardKey == Game.currentItem.getAttribute('key')){
        //match
        console.log('Match');
        card.active = false;
        Game.listenRefresh();
    }else{
        console.log('No match');
    }
}

Game.openCard = (e) => {
    let card = e.target;

    if(e.target.tagName == 'IMG'){
        console.log("Parent: ", e.target.parentNode)
        card = e.target.parentNode;
    }
    if(!card.getAttribute('key')){
        return;
    }
    console.log('Image key clicked: ', card.getAttribute('key'))

    let img = card.firstChild;

    if(img.style.display == 'block'){
        console.log("Block");
        return;
    }

    let tooltip = document.getElementById("tooltip");
    tooltip.textContent = card.getAttribute('text');
    tooltip.style.position = 'absolute';
    tooltip.style.left = getOffset(card).left + 'px';
    tooltip.style.top = getOffset(card).top - 45 + 'px';
    tooltip.style.display = 'block';


//    img.style.display = 'block';
// Hawl sound
    sounds.play(card.getAttribute('key'));

    if(state.firstImage && state.secondImage && state.firstImage.active && state.secondImage.active){
        clearTimeout(state.closeCardsTimeout);
        state.firstImage.childNodes[0].style.display = 'none'; 
        state.secondImage.childNodes[0].style.display = 'none'; 
        state.firstImage = null;
        state.secondImage = null;
    }

    if(img.style.display == 'none'){
        img.style.display = 'block';
        console.log(card.getAttribute('text'));
        elDescription.innerHTML = card.getAttribute('text');

        let footerImageDiv = document.getElementById('footer__image');
        footerImageDiv.classList.remove('footer__image-silent');
        footerImageDiv.classList.add('footer__image-speak');

        if(!state.firstImage){ //vse zavrene
            state.firstImage = card;
            console.log('First image: ', state.firstImage);
        }else{ //prvni uz je otevreny
            state.secondImage = card;
            console.log('Second img:', state.secondImage)
            if(state.secondImage.style.display == 'none'){state.secondImage.style.display = 'block'}

            if(state.firstImage.getAttribute('key') == state.secondImage.getAttribute('key')){ //shoda
                state.firstImage.active = false;
                state.secondImage.active = false;
                state.firstImage = null;
                state.secondImage = null;
            }else{
                state.lock = true;
                state.closeCardsTimeout =
                setTimeout(()=>{
                        state.firstImage.childNodes[0].style.display = 'none'; 
                        state.secondImage.childNodes[0].style.display = 'none';
                        state.firstImage = null;
                        state.secondImage = null;
                        state.lock = false;
                        tooltip.style.display = 'none';
                }, 1500);
            }
        }
    }
}

Game.createSound = (data) => {
    sounds = new Howl({
        src: [data.sound_file]  //['./data/sounds/en-food.mp3']
        });
        data.collection.forEach((item) => {
            let a = [item[2], item[3], item[0]];
            console.log('Start stop arr: ', a)
            sounds._sprite[item[0].trim()] = [item[2], (item[3] - item[2])];
        })
}

Game.playSound = () => {
    sounds.play(Game.currentItem.getAttribute('key'));
}

function createElementsBase(data){
    arr = [];

    let i = 0;
    data.collection.forEach(el => {
        console.log(el[1]);
        
        let div = document.createElement("div");
        let img = document.createElement("img");
        img.src = data.images + el[0].trim() + ".jpg";
        img.classList.add('cardImg');
        img.style.display = 'none';

        div.appendChild(img);
        div.setAttribute('key', el[0].trim());
        div.setAttribute('text', el[1].trim());
        div.classList.add('game__card');
        arr.push(div);
        
        i++;
    });
    return arr;
}

Game.createElements = (elGame, data) => {
    console.log('Creating elements')
    
    let arr = createElementsBase(data);
    arr.forEach(el => {
        let div2 = el.cloneNode(true);
        arr.push(div2);
    })

    arr.shuffle();

    //let elGame = document.getElementById('game');
    let w = elGame.clientWidth;
    let h = elGame.clientHeight;
    let size = computeSquare(w, h, arr.length);
    size = size - 4;

    arr.forEach(d => {
        d.active = true;
        d.style.width = size + "px";
        d.style.height = size  + "px";
        elGame.append(d);
    });

    elGame.addEventListener('click', Game.openCard);
}

Game.createElementsListen = function(elGame, data){
    Game.arr = createElementsBase(data);
    Game.arr.shuffle();

    let w = elGame.clientWidth;
    let h = elGame.clientHeight;
    let size = computeSquare(w, h, Game.arr.length);
    size = size - 4;

    Game.arr.forEach(d => {
        d.active = true;
        d.style.width = size + "px";
        d.style.height = size  + "px";
        d.firstChild.style.display = 'block';
    });

    Game.listenRefresh();

    elGame.addEventListener('click', Game.matchCard);
}   

Game.listenRefresh = () => {
    Game.elGame.innerHTML = '';

    Game.currentItem = Game.arr.find(i => i.active == true);
    if(!Game.currentItem){
        console.log('Done');
        return;
    }

    console.log('currentItem: '+ Game.currentItem.getAttribute('key'));
    let x = Game.arr.filter(i => i.getAttribute('key') != Game.currentItem.getAttribute('key')).slice(0, 4);
    x.push(Game.currentItem);
    x.shuffle();
    Game.currentFirstXItems = x;

    Game.currentFirstXItems.forEach(d => {
        Game.elGame.append(d);
    });
    Game.playSound();
}

Game.getData = async (gameId) => {
    let url = "./data/" + gameId +".json"
    const response = await fetch(url, {
        method: 'GET',
        headers: {
            "Content-Type": "application/json",
            "cache-control": "no-cache"
        }
    })
    
    const data = await response.json();
    return data;
}