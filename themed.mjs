const names = {
  Athlete: [
    'Nadia Comăneci', 'Wilma Rudolph', 'Althea Gibson', 'Billie Jean King', 'Florence Griffith Joyner',
    'Evonne Goolagong Cawley', 'Joan Joyce', 'Ilona Elek', 'Willa McGuire Cook', 'Nell Jackson',
    'Connie Carpenter Phinney', 'Pat Summitt', 'Constance Applebee', 'Věra Čáslavská', 'Christl Cranz',
    'Alice Coachman Davis', 'Muriel Grossfeld', 'Cheryl Miller', 'Ludmila Belousova', 'Irena Szewińska',
    'Kornelia Ender', 'Toni Stone', 'Liz Hartel', 'Rena Kanokogi', 'Jody Conradt', 'Judy Devlin Hashman',
    'Betty Hicks', 'Jackie Joyner-Kersee',
  ],
  Explorer: [
    'Sally Ride', 'Eileen Collins', 'Shannon Lucid', 'Sunita Williams', 'Yvonne Cagle', 'Ellen Ochoa',
    'Jeanette Epps', 'Joan Higginbotham', 'Mae Jemison', 'Stephanie Wilson', 'Jessica Watkins',
    'Kate Rubins', 'Christina Koch', 'Anne McClain', 'Peggy Whitson', 'Susan Helms', 'Kathryn Sullivan',
    'Samantha Cristoforetti', 'Nicole Stott', 'Loral O’Hara',
  ],
  Inventor: [
    'Mary Anderson', 'Patricia Bath', 'Marion Donovan', 'Margaret E. Knight', 'Stephanie Kwolek',
    'Hedy Lamarr', 'Chieko Asakawa', 'Mary Engle Pennington', 'Bette Nesmith Graham', 'Beulah Louise Henry',
  ],
  Scientist: [
    'Katherine Johnson', 'Dorothy Vaughan', 'Annie Easley', 'Christine Darden', 'Mary Jackson',
    'Sally Ride', 'Marla Pérez-Davis', 'Virginia Apgar', 'Andrea Ghez', 'Donna Strickland',
    'Emmanuelle Charpentier', 'Jennifer Doudna', 'Katalin Karikó', 'May-Britt Moser', ['Youyou', 'Tu Youyou'],
    'Barbara McClintock', 'Gerty Cori', 'Rosalyn Yalow', 'Gertrude Elion', 'Rita Levi-Montalcini',
    'Françoise Barré-Sinoussi', 'Ada Yonath', 'Elizabeth Blackburn', 'Carol Greider',
  ],
  Leader: [
    'Shirley Chisholm', 'Patsy Takemoto Mink', 'Dolores Huerta', 'Patricia Roberts Harris',
    'Rosa Parks', 'Susan B. Anthony', 'Elizabeth Cady Stanton', 'Harriet Tubman',
    'Mary McLeod Bethune', 'Ida B. Wells', 'Jacinda Ardern', 'Ellen Johnson Sirleaf',
  ],
  Artist: [
    'Louise Bourgeois', 'Faith Ringgold', 'Ruth Asawa', 'Alma Thomas', 'Augusta Savage',
    'Betye Saar', 'Helen Frankenthaler', 'Yayoi Kusama', 'Bridget Riley', 'Joan Mitchell',
  ],
  Writer: [
    'Audre Lorde', 'Toni Morrison', 'Louise Glück', 'Annie Ernaux', 'Olga Tokarczuk',
    'Herta Müller', 'Doris Lessing', 'Elfriede Jelinek', 'Wislawa Szymborska', 'Nadine Gordimer',
    'Gabriela Mistral', 'Pearl S. Buck', 'Grazia Deledda', 'Selma Lagerlöf',
  ],
  Musician: [
    'Marian Anderson', 'Nina Simone', 'Mahalia Jackson', 'Aretha Franklin', 'Dolly Parton',
    'Billie Holiday', 'Celia Cruz', 'Ruth Brown', 'Etta James', 'Patsy Cline', 'Miriam Makeba',
  ],
  Spiritual: [
    'Catherine of Siena', 'Julian of Norwich', 'Edith Stein', 'Thérèse of Lisieux',
    'Hildegard of Bingen', 'Clare of Assisi', 'Rābiʿa al-ʿAdawiyya', 'Bernadette Soubirous',
    'Mary MacKillop', 'Josephine Bakhita',
  ],
  'Pop Culture': [
    'Hattie McDaniel', 'Rita Moreno', 'Lucille Ball', 'Nichelle Nichols', 'Whoopi Goldberg',
    'Cicely Tyson', 'Michelle Yeoh', 'Awkwafina', 'Octavia Spencer', 'Viola Davis',
  ],
};

export const themedNames = Object.entries(names).flatMap(([theme, people]) => people.map(person => {
  const [name, namesake] = Array.isArray(person) ? person : [person.split(' ')[0], person];
  return [name, namesake, theme, 'Girl'];
}));
